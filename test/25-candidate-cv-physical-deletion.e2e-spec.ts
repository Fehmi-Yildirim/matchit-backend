/* eslint-disable @typescript-eslint/no-unsafe-member-access */

import { INestApplication } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';

import { PrismaService } from '../src/database/prisma.service';
import { createTestApp } from './helpers/create-test-app';

describe('25 - Candidate CV physical deletion (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let adminToken: string;
  let userId: string;
  let candidateId: string;

  let storageDirectory: string;
  let cvPath: string;
  let absoluteCvPath: string;

  let originalCvUploadDir: string | undefined;

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);

    originalCvUploadDir = process.env.CV_UPLOAD_DIR;

    storageDirectory = await mkdtemp(join(tmpdir(), 'matchit-cv-deletion-'));

    process.env.CV_UPLOAD_DIR = storageDirectory;

    await mkdir(join(storageDirectory, 'cvs'), {
      recursive: true,
    });

    const admin = await prisma.user.findFirstOrThrow({
      where: {
        role: 'ADMIN',
        status: 'ACTIVE',
      },
      select: {
        email: true,
      },
    });

    const loginResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: admin.email,
        password: 'Admin12345!',
      })
      .expect(201);

    adminToken = loginResponse.body.accessToken as string;

    const user = await prisma.user.create({
      data: {
        email: `cv-deletion-${Date.now()}@example.com`,
        passwordHash: 'not-used-for-login',
        firstName: 'CV',
        lastName: 'Deletion',
        role: 'CANDIDATE',
        status: 'ACTIVE',
      },
    });

    userId = user.id;

    cvPath = `cvs/${userId}.pdf`;
    absoluteCvPath = join(storageDirectory, cvPath);

    await writeFile(absoluteCvPath, 'test CV content');

    const candidate = await prisma.candidate.create({
      data: {
        userId,
        cvPath,
        cvOriginalName: 'test-cv.pdf',
        cvMimeType: 'application/pdf',
        cvSize: 15,
        cvRetentionConsent: true,
        cvConsentAt: new Date(),
      },
    });

    candidateId = candidate.id;
  });

  afterAll(async () => {
    if (userId) {
      await prisma.candidate.deleteMany({
        where: { userId },
      });

      await prisma.user.deleteMany({
        where: { id: userId },
      });
    }

    if (storageDirectory) {
      await rm(storageDirectory, {
        recursive: true,
        force: true,
      });
    }

    if (originalCvUploadDir === undefined) {
      delete process.env.CV_UPLOAD_DIR;
    } else {
      process.env.CV_UPLOAD_DIR = originalCvUploadDir;
    }

    await app?.close();
  });

  it('physically deletes the candidate, user and CV file', async () => {
    expect(existsSync(absoluteCvPath)).toBe(true);

    await request(app.getHttpServer())
      .delete(`/api/v1/users/${userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(existsSync(absoluteCvPath)).toBe(false);

    const deletedCandidate = await prisma.candidate.findUnique({
      where: { id: candidateId },
    });

    const deletedUser = await prisma.user.findUnique({
      where: { id: userId },
    });

    expect(deletedCandidate).toBeNull();
    expect(deletedUser).toBeNull();
  });
});
