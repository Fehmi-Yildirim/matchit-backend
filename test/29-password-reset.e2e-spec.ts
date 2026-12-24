import { INestApplication } from '@nestjs/common';
import { randomUUID, createHash } from 'node:crypto';
import * as argon2 from 'argon2';
import request from 'supertest';

import { PrismaService } from '../src/database/prisma.service';
import {
  EmailMessage,
  EmailProvider,
} from '../src/email/email-provider.interface';
import { createTestApp } from './helpers/create-test-app';

class MockEmailProvider implements EmailProvider {
  readonly messages: EmailMessage[] = [];

  send(message: EmailMessage): Promise<void> {
    this.messages.push(message);
    return Promise.resolve();
  }
}

describe('29 - Password reset (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let emailProvider: MockEmailProvider;

  const email = `password-reset-${randomUUID()}@example.com`;
  const initialPassword = 'InitialPassword123!';
  const newPassword = 'UpdatedPassword123!';

  let rawToken: string;

  beforeAll(async () => {
    emailProvider = new MockEmailProvider();

    app = await createTestApp({
      disableRateLimit: true,
      emailProvider,
    });

    prisma = app.get(PrismaService);

    await prisma.user.create({
      data: {
        email,
        passwordHash: await argon2.hash(initialPassword),
        firstName: 'Password',
        lastName: 'Reset Test',
        role: 'CANDIDATE',
        status: 'ACTIVE',
      },
    });
  });

  afterAll(async () => {
    await prisma.passwordResetToken.deleteMany({
      where: { user: { email } },
    });

    await prisma.user.deleteMany({
      where: { email },
    });

    await app.close();
  });

  it('should return a generic response for an unknown email', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'unknown@example.com' })
      .expect(201);

    expect((response.body as { message: string }).message).toBe(
      'If an account exists for this email address, a password reset link has been sent.',
    );

    expect(emailProvider.messages).toHaveLength(0);
  });

  it('should send a reset email and store only the token hash', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email })
      .expect(201);

    expect((response.body as { message: string }).message).toBe(
      'If an account exists for this email address, a password reset link has been sent.',
    );

    expect(emailProvider.messages).toHaveLength(1);

    const message = emailProvider.messages[0];

    expect(message.to).toBe(email);
    expect(message.subject).toBe('Reset your MatchIT password');

    const linkMatch = message.text.match(
      /https?:\/\/\S+\/reset-password\?token=([a-f0-9]{64})/,
    );

    if (!linkMatch?.[1]) {
      throw new Error('Reset link did not contain a token');
    }

    rawToken = linkMatch[1];

    const expectedHash = createHash('sha256').update(rawToken).digest('hex');

    const storedToken = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: expectedHash },
    });

    if (!storedToken) {
      throw new Error('Reset token was not stored');
    }
    expect(storedToken.tokenHash).not.toBe(rawToken);
    expect(storedToken.usedAt).toBeNull();
    expect(storedToken.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('should reject an invalid reset token', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({
        token: 'invalid-token',
        newPassword,
      })
      .expect(401);
  });

  it('should reject an expired reset token', async () => {
    const expiredToken = randomUUID().replace(/-/g, '');
    const tokenHash = createHash('sha256').update(expiredToken).digest('hex');

    const user = await prisma.user.findUniqueOrThrow({
      where: { email },
      select: { id: true },
    });

    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() - 60_000),
      },
    });

    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({
        token: expiredToken,
        newPassword,
      })
      .expect(401);
  });

  it('should reset the password and allow login with the new password', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({
        token: rawToken,
        newPassword,
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email,
        password: initialPassword,
      })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email,
        password: newPassword,
      })
      .expect(201);
  });

  it('should reject a token that has already been used', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({
        token: rawToken,
        newPassword: 'AnotherPassword123!',
      })
      .expect(401);
  });
});
