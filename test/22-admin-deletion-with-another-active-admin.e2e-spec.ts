/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */

import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { UserRole, UserStatus } from '../generated/prisma/enums';
import { PrismaService } from '../src/database/prisma.service';
import { createTestApp } from './helpers/create-test-app';

describe('22 - Admin deletion with another active admin (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;

  let secondAdminId: string;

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

    const secondAdmin = await prisma.user.create({
      data: {
        email: `second-admin-${Date.now()}@example.com`,
        passwordHash: 'test-password-hash',
        firstName: 'Second',
        lastName: 'Admin',
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
      },
    });

    secondAdminId = secondAdmin.id;
  });

  it('should permanently delete another ADMIN when an active ADMIN remains', async () => {
    const response = await request(app.getHttpServer())
      .delete(`/api/v1/users/${secondAdminId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body).toMatchObject({
      id: secondAdminId,
      role: 'ADMIN',
      status: 'ACTIVE',
    });
  });

  it('should delete the second ADMIN while preserving the requesting ADMIN', async () => {
    const deletedAdmin = await prisma.user.findUnique({
      where: { id: secondAdminId },
    });

    expect(deletedAdmin).toBeNull();

    const remainingAdmin = await prisma.user.findUnique({
      where: { email: 'admin@example.com' },
    });

    expect(remainingAdmin).not.toBeNull();
    expect(remainingAdmin?.role).toBe(UserRole.ADMIN);
    expect(remainingAdmin?.status).toBe(UserStatus.ACTIVE);
  });

  afterAll(async () => {
    if (prisma && secondAdminId) {
      await prisma.user.deleteMany({
        where: { id: secondAdminId },
      });
    }

    await app.close();
  });
});
