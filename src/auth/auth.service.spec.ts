import {
  Logger,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'crypto';
import * as argon2 from 'argon2';

import { PrismaService } from '../database/prisma.service';
import { EmailMessage } from '../email/email-provider.interface';
import { EmailService } from '../email/email.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;

  const prisma = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    passwordResetToken: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const transaction = {
    user: {
      update: jest.fn(),
    },
    passwordResetToken: {
      updateMany: jest.fn(),
      create: jest.fn(),
    },
  };

  const jwtService = {
    signAsync: jest.fn(),
  };

  const configService = {
    get: jest.fn(),
    getOrThrow: jest.fn(),
  };

  const emailService = {
    send: jest.fn(),
  };

  const createDemoUser = (overrides = {}) => ({
    id: 'demo-user-123',
    email: 'demo@example.com',
    firstName: 'Demo',
    lastName: 'User',
    role: 'CANDIDATE',
    status: 'ACTIVE',
    isDemo: true,
    passwordHash: 'not-used-for-demo-login',
    ...overrides,
  });

  const hashToken = (token: string) =>
    createHash('sha256').update(token).digest('hex');

  beforeEach(() => {
    jest.clearAllMocks();

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
      emailService as unknown as EmailService,
    );

    prisma.$transaction.mockImplementation((callback: (tx: typeof transaction) => Promise<unknown>) =>
      callback(transaction),
    );

    transaction.passwordResetToken.updateMany.mockResolvedValue({
      count: 1,
    });

    transaction.passwordResetToken.create.mockResolvedValue({
      id: 'reset-token-123',
    });

    transaction.user.update.mockResolvedValue({});

    configService.get.mockReturnValue('demo@example.com');
    configService.getOrThrow.mockReturnValue(
      'https://app.example.com/reset-password',
    );

    jwtService.signAsync.mockResolvedValue('demo-access-token');
    emailService.send.mockResolvedValue(undefined);
  });

  describe('forgotPassword', () => {
    it('creates a hashed reset token and sends a reset email', async () => {
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-123',
        email: 'user@example.com',
      });

      const result = await service.forgotPassword({
        email: 'USER@example.com',
      });

      expect(result.message).toContain(
        'If an account exists for this email address',
      );

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { email: 'user@example.com' },
        select: {
          id: true,
          email: true,
        },
      });

      expect(transaction.passwordResetToken.updateMany).toHaveBeenCalledWith({
        where: {
          userId: 'user-123',
          usedAt: null,
        },
        data: {
          usedAt: expect.any(Date) as Date,
        },
      });

      const createCall = (transaction.passwordResetToken.create.mock.calls as unknown as [[
        { data: { userId: string; tokenHash: string; expiresAt: Date } },
      ]])[0][0];

      expect(createCall.data.userId).toBe('user-123');
      expect(createCall.data.tokenHash).toMatch(/^[a-f0-9]{64}$/);
      expect(createCall.data.expiresAt).toBeInstanceOf(Date);

      expect(emailService.send).toHaveBeenCalledTimes(1);

      const email = (emailService.send.mock.calls as unknown as [[EmailMessage]])[0][0];

      expect(email.to).toBe('user@example.com');
      expect(email.subject).toBe('Reset your MatchIT password');
      expect(email.text).toContain('reset-password?token=');
    });

    it('returns a generic response when the user does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      const result = await service.forgotPassword({
        email: 'unknown@example.com',
      });

      expect(result.message).toContain(
        'If an account exists for this email address',
      );

      expect(emailService.send).not.toHaveBeenCalled();
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('deletes the reset token when sending the email fails', async () => {
      const loggerError = jest
        .spyOn(Logger.prototype, 'error')
        .mockImplementation(() => {});
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-123',
        email: 'user@example.com',
      });

      emailService.send.mockRejectedValue(
        new Error('Email provider unavailable'),
      );

      const result = await service.forgotPassword({
        email: 'user@example.com',
      });

      expect(result.message).toContain(
        'If an account exists for this email address',
      );

      expect(prisma.passwordResetToken.deleteMany).toHaveBeenCalledWith({
        where: { id: 'reset-token-123' },
      });
      expect(loggerError).toHaveBeenCalledWith(
        'Password reset email could not be sent.',
        expect.any(String),
      );
      loggerError.mockRestore();
    });
  });

  describe('resetPassword', () => {
    const rawToken = 'a'.repeat(64);

    const validToken = {
      id: 'reset-token-123',
      userId: 'user-123',
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    };

    beforeEach(() => {
      prisma.passwordResetToken.findUnique.mockResolvedValue(validToken);
    });

    it('resets the password with a valid token', async () => {
      const result = await service.resetPassword({
        token: rawToken,
        newPassword: 'new-secure-password',
      });

      expect(prisma.passwordResetToken.findUnique).toHaveBeenCalledWith({
        where: {
          tokenHash: hashToken(rawToken),
        },
        select: {
          id: true,
          userId: true,
          expiresAt: true,
          usedAt: true,
        },
      });

      expect(transaction.passwordResetToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'reset-token-123',
            usedAt: null,
            expiresAt: { gt: expect.any(Date) as Date },
          },
          data: {
            usedAt: expect.any(Date) as Date,
          },
        }),
      );

      expect(transaction.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'user-123' },
          data: {
            passwordHash: expect.any(String) as string,
          },
        }),
      );

      const passwordHash =
        (transaction.user.update.mock.calls as unknown as [[{ data: { passwordHash: string } }]])[0][0].data.passwordHash;

      expect(await argon2.verify(passwordHash, 'new-secure-password')).toBe(
        true,
      );

      expect(transaction.passwordResetToken.updateMany).toHaveBeenCalledTimes(
        2,
      );

      expect(result.message).toBe('Your password has been reset successfully.');
    });

    it('rejects an unknown token', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue(null);

      await expect(
        service.resetPassword({
          token: rawToken,
          newPassword: 'new-secure-password',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects an expired token', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        ...validToken,
        expiresAt: new Date(Date.now() - 60_000),
      });

      await expect(
        service.resetPassword({
          token: rawToken,
          newPassword: 'new-secure-password',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects an already used token', async () => {
      prisma.passwordResetToken.findUnique.mockResolvedValue({
        ...validToken,
        usedAt: new Date(),
      });

      await expect(
        service.resetPassword({
          token: rawToken,
          newPassword: 'new-secure-password',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('rejects a token that was consumed concurrently', async () => {
      transaction.passwordResetToken.updateMany.mockResolvedValueOnce({
        count: 0,
      });

      await expect(
        service.resetPassword({
          token: rawToken,
          newPassword: 'new-secure-password',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);

      expect(transaction.user.update).not.toHaveBeenCalled();
    });
  });

  describe('demoLogin', () => {
    it('logs in an active candidate demo account', async () => {
      const user = createDemoUser();
      prisma.user.findUnique.mockResolvedValue(user);

      const result = await service.demoLogin({
        role: 'CANDIDATE',
      });

      expect(configService.get).toHaveBeenCalledWith('DEMO_CANDIDATE_EMAIL');

      expect(result.user).toEqual({
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        status: user.status,
        isDemo: true,
      });

      expect(result.accessToken).toBe('demo-access-token');
    });

    it('logs in an active recruiter demo account', async () => {
      const user = createDemoUser({
        id: 'demo-recruiter-123',
        email: 'recruiter@example.com',
        role: 'RECRUITER',
      });

      configService.get.mockReturnValue('recruiter@example.com');
      prisma.user.findUnique.mockResolvedValue(user);

      const result = await service.demoLogin({
        role: 'RECRUITER',
      });

      expect(configService.get).toHaveBeenCalledWith('DEMO_RECRUITER_EMAIL');

      expect(result.user.role).toBe('RECRUITER');
      expect(result.accessToken).toBe('demo-access-token');
    });

    it('rejects demo login when the email configuration is missing', async () => {
      configService.get.mockReturnValue(undefined);

      await expect(
        service.demoLogin({ role: 'CANDIDATE' }),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);

      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('rejects demo login when the configured account does not exist', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.demoLogin({ role: 'CANDIDATE' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects an account that is not marked as a demo account', async () => {
      prisma.user.findUnique.mockResolvedValue(
        createDemoUser({ isDemo: false }),
      );

      await expect(
        service.demoLogin({ role: 'CANDIDATE' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects an inactive demo account', async () => {
      prisma.user.findUnique.mockResolvedValue(
        createDemoUser({ status: 'PENDING' }),
      );

      await expect(
        service.demoLogin({ role: 'CANDIDATE' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('rejects a demo account with the wrong role', async () => {
      prisma.user.findUnique.mockResolvedValue(
        createDemoUser({ role: 'RECRUITER' }),
      );

      await expect(
        service.demoLogin({ role: 'CANDIDATE' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });
});
