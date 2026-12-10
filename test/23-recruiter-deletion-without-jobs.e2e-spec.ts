/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */

import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import { UserRole, UserStatus } from '../generated/prisma/enums';
import { PrismaService } from '../src/database/prisma.service';
import { createTestApp } from './helpers/create-test-app';

describe('23 - Recruiter deletion without jobs (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;

  let companyId: string;
  let recruiterUserId: string;
  let recruiterId: string;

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

    const company = await prisma.company.create({
      data: {
        name: 'Recruiter No Jobs Test Company',
        slug: `recruiter-no-jobs-${Date.now()}`,
      },
    });

    companyId = company.id;

    const recruiterUser = await prisma.user.create({
      data: {
        email: `recruiter-no-jobs-${Date.now()}@example.com`,
        passwordHash: 'test-password-hash',
        firstName: 'No',
        lastName: 'Jobs',
        role: UserRole.RECRUITER,
        status: UserStatus.ACTIVE,
      },
    });

    recruiterUserId = recruiterUser.id;

    const recruiter = await prisma.recruiter.create({
      data: {
        userId: recruiterUserId,
        companyId,
      },
    });

    recruiterId = recruiter.id;
  });

  it('should permanently delete a recruiter without jobs', async () => {
    const response = await request(app.getHttpServer())
      .delete(`/api/v1/users/${recruiterUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body).toMatchObject({
      id: recruiterUserId,
      role: 'RECRUITER',
    });
  });

  it('should delete the recruiter and its user record', async () => {
    const recruiter = await prisma.recruiter.findUnique({
      where: { id: recruiterId },
    });

    expect(recruiter).toBeNull();

    const user = await prisma.user.findUnique({
      where: { id: recruiterUserId },
    });

    expect(user).toBeNull();
  });

  it('should preserve the associated company', async () => {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
    });

    expect(company).not.toBeNull();
    expect(company?.name).toBe('Recruiter No Jobs Test Company');
  });

  afterAll(async () => {
    if (prisma && recruiterId) {
      await prisma.recruiter.deleteMany({
        where: { id: recruiterId },
      });
    }

    if (prisma && recruiterUserId) {
      await prisma.user.deleteMany({
        where: { id: recruiterUserId },
      });
    }

    if (prisma && companyId) {
      await prisma.company.deleteMany({
        where: { id: companyId },
      });
    }

    await app.close();
  });
});
