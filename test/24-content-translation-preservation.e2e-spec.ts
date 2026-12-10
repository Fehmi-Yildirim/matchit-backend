/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */

import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { ContentStatus, UserRole, UserStatus } from '../generated/prisma/enums';
import { PrismaService } from '../src/database/prisma.service';
import { createTestApp } from './helpers/create-test-app';

describe('24 - Content translation preservation (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;

  let userId: string;
  let pageId: string;
  let translationId: string;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);

    const loginResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@example.com',
        password: 'Admin12345!',
      })
      .expect(201);

    adminToken = loginResponse.body.accessToken;

    const user = await prisma.user.create({
      data: {
        email: `content-editor-${Date.now()}@example.com`,
        passwordHash: 'test-password-hash',
        firstName: 'Content',
        lastName: 'Editor',
        role: UserRole.CANDIDATE,
        status: UserStatus.ACTIVE,
      },
    });

    userId = user.id;

    const page = await prisma.contentPage.create({
      data: {},
    });

    pageId = page.id;

    const translation = await prisma.contentTranslation.create({
      data: {
        pageId,
        locale: 'en',
        slug: `deletion-test-${Date.now()}`,
        title: 'Preserved Content',
        content: {
          body: 'This content must remain after user deletion.',
        },
        status: ContentStatus.DRAFT,
        updatedById: userId,
      },
    });

    translationId = translation.id;
  });

  it('should permanently delete the content editor', async () => {
    const response = await request(app.getHttpServer())
      .delete(`/api/v1/users/${userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body).toMatchObject({
      id: userId,
      role: 'CANDIDATE',
    });
  });

  it('should preserve the ContentTranslation and clear updatedById', async () => {
    const translation = await prisma.contentTranslation.findUnique({
      where: { id: translationId },
    });

    expect(translation).not.toBeNull();
    expect(translation?.title).toBe('Preserved Content');
    expect(translation?.updatedById).toBeNull();
  });

  it('should preserve the associated ContentPage', async () => {
    const page = await prisma.contentPage.findUnique({
      where: { id: pageId },
    });

    expect(page).not.toBeNull();
  });

  it('should permanently remove the original user', async () => {
    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    expect(user).toBeNull();
  });

  afterAll(async () => {
    if (prisma && pageId) {
      await prisma.contentPage.deleteMany({
        where: { id: pageId },
      });
    }

    if (prisma && userId) {
      await prisma.user.deleteMany({
        where: { id: userId },
      });
    }

    await app.close();
  });
});
