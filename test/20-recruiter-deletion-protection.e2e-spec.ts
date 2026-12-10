/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */

import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import {
  EmploymentType,
  JobStatus,
  UserRole,
  UserStatus,
  WorkMode,
} from '../generated/prisma/enums';
import { PrismaService } from '../src/database/prisma.service';
import { createTestApp } from './helpers/create-test-app';

describe('20 - Recruiter deletion protection (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;

  let companyId: string;
  let recruiterUserId: string;
  let recruiterId: string;
  let jobId: string;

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
        name: 'Recruiter Deletion Test Company',
        slug: `recruiter-deletion-${Date.now()}`,
      },
    });

    companyId = company.id;

    const recruiterUser = await prisma.user.create({
      data: {
        email: `recruiter-deletion-${Date.now()}@example.com`,
        passwordHash: 'test-password-hash',
        firstName: 'Deletion',
        lastName: 'Recruiter',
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

    const job = await prisma.job.create({
      data: {
        companyId,
        createdByRecruiterId: recruiterId,
        title: 'Recruiter Deletion Test Job',
        description: 'Job used for recruiter deletion protection tests.',
        employmentType: EmploymentType.FULL_TIME,
        workMode: WorkMode.REMOTE,
        status: JobStatus.PUBLISHED,
      },
    });

    jobId = job.id;
  });

  it('should prevent deleting a recruiter with jobs', async () => {
    const response = await request(app.getHttpServer())
      .delete(`/api/v1/users/${recruiterUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(409);

    expect(response.body.message).toBe(
      'User cannot be deleted because the recruiter has jobs',
    );

    const recruiter = await prisma.recruiter.findUnique({
      where: { id: recruiterId },
    });

    expect(recruiter).not.toBeNull();

    const user = await prisma.user.findUnique({
      where: { id: recruiterUserId },
    });

    expect(user).not.toBeNull();

    const job = await prisma.job.findUnique({
      where: { id: jobId },
    });

    expect(job).not.toBeNull();
  });

  afterAll(async () => {
    if (prisma) {
      if (jobId) {
        await prisma.job.deleteMany({
          where: { id: jobId },
        });
      }

      if (recruiterId) {
        await prisma.recruiter.deleteMany({
          where: { id: recruiterId },
        });
      }

      if (recruiterUserId) {
        await prisma.user.deleteMany({
          where: { id: recruiterUserId },
        });
      }

      if (companyId) {
        await prisma.company.deleteMany({
          where: { id: companyId },
        });
      }
    }

    await app.close();
  });
});
