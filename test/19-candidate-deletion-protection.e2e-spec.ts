/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */

import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import {
  ApplicationStatus,
  EmploymentType,
  JobStatus,
  UserRole,
  UserStatus,
  WorkMode,
} from '../generated/prisma/enums';
import { PrismaService } from '../src/database/prisma.service';
import { createTestApp } from './helpers/create-test-app';

describe('19 - Candidate deletion protection (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;

  let companyId: string;
  let recruiterUserId: string;
  let recruiterId: string;
  let jobId: string;

  let applicationCandidateUserId: string;
  let applicationCandidateId: string;

  let matchCandidateUserId: string;
  let matchCandidateId: string;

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
        name: 'Deletion Protection Test Company',
        slug: `deletion-protection-${Date.now()}`,
      },
    });

    companyId = company.id;

    const recruiterUser = await prisma.user.create({
      data: {
        email: `deletion-recruiter-${Date.now()}@example.com`,
        passwordHash: 'test-password-hash',
        firstName: 'Test',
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
        title: 'Deletion Protection Test Job',
        description: 'Job used for candidate deletion protection tests.',
        employmentType: EmploymentType.FULL_TIME,
        workMode: WorkMode.REMOTE,
        status: JobStatus.PUBLISHED,
      },
    });

    jobId = job.id;

    const applicationCandidateUser = await prisma.user.create({
      data: {
        email: `application-candidate-${Date.now()}@example.com`,
        passwordHash: 'test-password-hash',
        firstName: 'Application',
        lastName: 'Candidate',
        role: UserRole.CANDIDATE,
        status: UserStatus.ACTIVE,
      },
    });

    applicationCandidateUserId = applicationCandidateUser.id;

    const applicationCandidate = await prisma.candidate.create({
      data: {
        userId: applicationCandidateUserId,
      },
    });

    applicationCandidateId = applicationCandidate.id;

    await prisma.application.create({
      data: {
        candidateId: applicationCandidateId,
        jobId,
        status: ApplicationStatus.PENDING,
      },
    });

    const matchCandidateUser = await prisma.user.create({
      data: {
        email: `match-candidate-${Date.now()}@example.com`,
        passwordHash: 'test-password-hash',
        firstName: 'Match',
        lastName: 'Candidate',
        role: UserRole.CANDIDATE,
        status: UserStatus.ACTIVE,
      },
    });

    matchCandidateUserId = matchCandidateUser.id;

    const matchCandidate = await prisma.candidate.create({
      data: {
        userId: matchCandidateUserId,
      },
    });

    matchCandidateId = matchCandidate.id;

    await prisma.match.create({
      data: {
        candidateId: matchCandidateId,
        jobId,
        overallScore: 0.85,
      },
    });
  });

  it('should prevent deleting a candidate with applications', async () => {
    const response = await request(app.getHttpServer())
      .delete(`/api/v1/users/${applicationCandidateUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(409);

    expect(response.body.message).toBe(
      'User cannot be deleted because the candidate has applications or matches',
    );

    const candidate = await prisma.candidate.findUnique({
      where: { id: applicationCandidateId },
    });

    expect(candidate).not.toBeNull();

    const user = await prisma.user.findUnique({
      where: { id: applicationCandidateUserId },
    });

    expect(user).not.toBeNull();
  });

  it('should prevent deleting a candidate with matches', async () => {
    const response = await request(app.getHttpServer())
      .delete(`/api/v1/users/${matchCandidateUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(409);

    expect(response.body.message).toBe(
      'User cannot be deleted because the candidate has applications or matches',
    );

    const candidate = await prisma.candidate.findUnique({
      where: { id: matchCandidateId },
    });

    expect(candidate).not.toBeNull();

    const user = await prisma.user.findUnique({
      where: { id: matchCandidateUserId },
    });

    expect(user).not.toBeNull();
  });

  afterAll(async () => {
    if (prisma) {
      if (applicationCandidateId) {
        await prisma.application.deleteMany({
          where: { candidateId: applicationCandidateId },
        });

        await prisma.candidate.deleteMany({
          where: { id: applicationCandidateId },
        });

        await prisma.user.deleteMany({
          where: { id: applicationCandidateUserId },
        });
      }

      if (matchCandidateId) {
        await prisma.match.deleteMany({
          where: { candidateId: matchCandidateId },
        });

        await prisma.candidate.deleteMany({
          where: { id: matchCandidateId },
        });

        await prisma.user.deleteMany({
          where: { id: matchCandidateUserId },
        });
      }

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
