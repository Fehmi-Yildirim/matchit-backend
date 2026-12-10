/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */

import { INestApplication } from '@nestjs/common';
import request from 'supertest';

import {
  CandidateSkillSource,
  SkillCategory,
  UserRole,
  UserStatus,
} from '../generated/prisma/enums';
import { PrismaService } from '../src/database/prisma.service';
import { createTestApp } from './helpers/create-test-app';

describe('21 - Candidate deletion without history (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let adminToken: string;

  let userId: string;
  let candidateId: string;
  let candidateSkillId: string;
  let skillId: string;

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
        email: `candidate-no-history-${Date.now()}@example.com`,
        passwordHash: 'test-password-hash',
        firstName: 'No',
        lastName: 'History',
        role: UserRole.CANDIDATE,
        status: UserStatus.ACTIVE,
      },
    });

    userId = user.id;

    const candidate = await prisma.candidate.create({
      data: {
        userId,
      },
    });

    candidateId = candidate.id;

    const skill = await prisma.skill.create({
      data: {
        name: 'Deletion Test Skill',
        slug: `deletion-test-skill-${Date.now()}`,
        category: SkillCategory.BACKEND,
      },
    });

    skillId = skill.id;

    const candidateSkill = await prisma.candidateSkill.create({
      data: {
        candidateId,
        skillId,
        proficiencyLevel: 3,
        source: CandidateSkillSource.SELF_REPORTED,
      },
    });

    candidateSkillId = candidateSkill.id;
  });

  it('should permanently delete a candidate without applications or matches', async () => {
    const response = await request(app.getHttpServer())
      .delete(`/api/v1/users/${userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body).toMatchObject({
      id: userId,
      role: 'CANDIDATE',
    });
  });

  it('should delete the candidate and its CandidateSkill records', async () => {
    const candidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
    });

    expect(candidate).toBeNull();

    const candidateSkill = await prisma.candidateSkill.findUnique({
      where: { id: candidateSkillId },
    });

    expect(candidateSkill).toBeNull();

    const user = await prisma.user.findUnique({
      where: { id: userId },
    });

    expect(user).toBeNull();
  });

  it('should preserve the shared Skill record', async () => {
    const skill = await prisma.skill.findUnique({
      where: { id: skillId },
    });

    expect(skill).not.toBeNull();
    expect(skill?.name).toBe('Deletion Test Skill');
  });

  afterAll(async () => {
    if (prisma && skillId) {
      await prisma.skill.deleteMany({
        where: { id: skillId },
      });
    }

    await app.close();
  });
});
