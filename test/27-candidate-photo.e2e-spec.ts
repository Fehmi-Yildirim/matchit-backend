/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */

import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/database/prisma.service';
import * as argon2 from 'argon2';
import request, { Response } from 'supertest';
import { randomBytes } from 'node:crypto';
import { createTestApp } from './helpers/create-test-app';
import { existsSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

interface LoginResponse {
  accessToken: string;
}

describe('27 - Candidate Photo (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let candidateToken: string;
  let recruiterToken: string;
  let candidateId: string;

  const emailPrefix = 'e2e-candidate-photo-';
  const baseUrl = '/api/v1/candidates/me/photo';

  const auth = (token: string) => ({
    Authorization: `Bearer ${token}`,
  });

  // Minimal PNG data with a valid PNG signature.
  const createPngContent = () =>
    Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), randomBytes(64)]);

  const parseImageResponse = (
    response: Response,
    callback: (error: Error | null, body?: Buffer) => void,
  ): void => {
    const chunks: Buffer[] = [];

    response.on('data', (chunk: Buffer | string) => {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    });

    response.on('end', () => {
      callback(null, Buffer.concat(chunks));
    });

    response.on('error', (error: Error) => {
      callback(error);
    });
  };

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);

    const password = 'TestPassword123!';
    const passwordHash = await argon2.hash(password);
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const candidateEmail = `${emailPrefix}${suffix}@matchit.test`;
    const recruiterEmail = `${emailPrefix}recruiter-${suffix}@matchit.test`;

    await prisma.user.create({
      data: {
        email: candidateEmail,
        passwordHash,
        firstName: 'E2E',
        lastName: 'Photo Candidate',
        role: 'CANDIDATE',
        status: 'ACTIVE',
      },
    });

    await prisma.user.create({
      data: {
        email: recruiterEmail,
        passwordHash,
        firstName: 'E2E',
        lastName: 'Photo Recruiter',
        role: 'RECRUITER',
        status: 'ACTIVE',
      },
    });

    const login = async (email: string): Promise<string> => {
      const response = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email, password })
        .expect(201);

      return (response.body as LoginResponse).accessToken;
    };

    candidateToken = await login(candidateEmail);
    recruiterToken = await login(recruiterEmail);

    const candidateProfile = await request(app.getHttpServer())
      .post('/api/v1/candidates')
      .set(auth(candidateToken))
      .send({})
      .expect(201);

    candidateId = candidateProfile.body.id;

    expect(candidateId).toBeDefined();
  });

  afterAll(async () => {
    if (prisma) {
      const candidates = await prisma.candidate.findMany({
        where: {
          user: {
            email: {
              startsWith: emailPrefix,
            },
          },
        },
        select: {
          photoPath: true,
        },
      });

      const storageRoot =
        process.env.CV_UPLOAD_DIR || join(process.cwd(), 'uploads');

      // Clean up any remaining physical profile photos.
      for (const candidate of candidates) {
        if (candidate.photoPath) {
          const photoPath = join(storageRoot, candidate.photoPath);

          if (existsSync(photoPath)) {
            unlinkSync(photoPath);
          }
        }
      }

      await prisma.candidate.deleteMany({
        where: {
          user: {
            email: {
              startsWith: emailPrefix,
            },
          },
        },
      });

      await prisma.user.deleteMany({
        where: {
          email: {
            startsWith: emailPrefix,
          },
        },
      });
    }

    if (app) {
      await app.close();
    }
  });

  describe('Authentication and authorization', () => {
    it('should reject unauthenticated photo upload', async () => {
      await request(app.getHttpServer())
        .post(baseUrl)
        .attach('photo', createPngContent(), {
          filename: 'profile.png',
          contentType: 'image/png',
        })
        .expect(401);
    });

    it('should reject unauthenticated photo retrieval', async () => {
      await request(app.getHttpServer()).get(baseUrl).expect(401);
    });

    it('should reject unauthenticated photo deletion', async () => {
      await request(app.getHttpServer()).delete(baseUrl).expect(401);
    });

    it('should reject photo upload by a recruiter', async () => {
      await request(app.getHttpServer())
        .post(baseUrl)
        .set(auth(recruiterToken))
        .attach('photo', createPngContent(), {
          filename: 'profile.png',
          contentType: 'image/png',
        })
        .expect(403);
    });

    it('should reject photo retrieval by a recruiter', async () => {
      await request(app.getHttpServer())
        .get(baseUrl)
        .set(auth(recruiterToken))
        .expect(403);
    });
  });

  describe('Profile photo upload', () => {
    it('should initially have no profile photo', async () => {
      const candidate = await prisma.candidate.findUnique({
        where: {
          id: candidateId,
        },
      });

      expect(candidate?.photoPath).toBeNull();

      await request(app.getHttpServer())
        .get(baseUrl)
        .set(auth(candidateToken))
        .expect(404);
    });

    it('should upload a PNG profile photo', async () => {
      const photoContent = createPngContent();

      const response = await request(app.getHttpServer())
        .post(baseUrl)
        .set(auth(candidateToken))
        .attach('photo', photoContent, {
          filename: 'candidate-profile.png',
          contentType: 'image/png',
        })
        .expect(201);

      expect(response.body.photoUrl).toBe(baseUrl);

      const candidate = await prisma.candidate.findUnique({
        where: {
          id: candidateId,
        },
      });

      expect(candidate?.photoPath).toEqual(expect.any(String));

      const normalizedPath = candidate.photoPath.replace(/\\/g, '/');

      expect(normalizedPath).toMatch(/^profile-photos\/[0-9a-f-]+\.png$/);

      const storageRoot =
        process.env.CV_UPLOAD_DIR || join(process.cwd(), 'uploads');

      const absolutePhotoPath = join(storageRoot, candidate.photoPath);

      expect(existsSync(absolutePhotoPath)).toBe(true);
    });

    it('should reject an invalid image file', async () => {
      const invalidImage = randomBytes(64);

      await request(app.getHttpServer())
        .post(baseUrl)
        .set(auth(candidateToken))
        .attach('photo', invalidImage, {
          filename: 'malicious.png',
          contentType: 'image/png',
        })
        .expect(400);
    });

    it('should reject a request without a photo', async () => {
      await request(app.getHttpServer())
        .post(baseUrl)
        .set(auth(candidateToken))
        .expect(400);
    });
  });

  describe('Profile photo retrieval', () => {
    it('should retrieve the uploaded profile photo', async () => {
      const response = await request(app.getHttpServer())
        .get(baseUrl)
        .set(auth(candidateToken))
        .buffer(true)
        .parse(parseImageResponse)
        .expect(200);

      expect(response.headers['content-type']).toMatch(/image\/png/);
      expect(response.headers['content-disposition']).toMatch(/inline/);
      expect(response.headers['cache-control']).toBe(
        'private, no-store, max-age=0',
      );
      expect(response.headers['x-content-type-options']).toBe('nosniff');

      expect(Buffer.isBuffer(response.body)).toBe(true);
      expect((response.body as Buffer).subarray(0, 8)).toEqual(
        Buffer.from('89504e470d0a1a0a', 'hex'),
      );
    });
  });

  describe('Profile photo replacement', () => {
    it('should replace an existing profile photo and remove the old file', async () => {
      const oldCandidate = await prisma.candidate.findUnique({
        where: {
          id: candidateId,
        },
        select: {
          photoPath: true,
        },
      });

      expect(oldCandidate?.photoPath).toEqual(expect.any(String));

      const storageRoot =
        process.env.CV_UPLOAD_DIR || join(process.cwd(), 'uploads');

      const oldPhotoAbsolutePath = join(storageRoot, oldCandidate.photoPath);

      expect(existsSync(oldPhotoAbsolutePath)).toBe(true);

      const newPhotoContent = createPngContent();

      const response = await request(app.getHttpServer())
        .post(baseUrl)
        .set(auth(candidateToken))
        .attach('photo', newPhotoContent, {
          filename: 'updated-profile.png',
          contentType: 'image/png',
        })
        .expect(201);

      expect(response.body.photoUrl).toBe(baseUrl);

      const updatedCandidate = await prisma.candidate.findUnique({
        where: {
          id: candidateId,
        },
        select: {
          photoPath: true,
        },
      });

      expect(updatedCandidate?.photoPath).toEqual(expect.any(String));
      expect(updatedCandidate?.photoPath).not.toBe(oldCandidate?.photoPath);

      // The old physical photo must be removed after replacement.
      expect(existsSync(oldPhotoAbsolutePath)).toBe(false);

      const responseAfterReplacement = await request(app.getHttpServer())
        .get(baseUrl)
        .set(auth(candidateToken))
        .buffer(true)
        .parse(parseImageResponse)
        .expect(200);

      expect((responseAfterReplacement.body as Buffer).subarray(0, 8)).toEqual(
        Buffer.from('89504e470d0a1a0a', 'hex'),
      );
    });
  });

  describe('Profile photo deletion', () => {
    it('should delete the profile photo and its physical file', async () => {
      const candidate = await prisma.candidate.findUnique({
        where: {
          id: candidateId,
        },
        select: {
          photoPath: true,
        },
      });

      expect(candidate?.photoPath).toEqual(expect.any(String));

      const storageRoot =
        process.env.CV_UPLOAD_DIR || join(process.cwd(), 'uploads');

      const absolutePhotoPath = join(storageRoot, candidate.photoPath);

      expect(existsSync(absolutePhotoPath)).toBe(true);

      await request(app.getHttpServer())
        .delete(baseUrl)
        .set(auth(candidateToken))
        .expect(200);

      const updatedCandidate = await prisma.candidate.findUnique({
        where: {
          id: candidateId,
        },
      });

      expect(updatedCandidate?.photoPath).toBeNull();
      expect(existsSync(absolutePhotoPath)).toBe(false);
    });

    it('should reject retrieval after the photo has been deleted', async () => {
      await request(app.getHttpServer())
        .get(baseUrl)
        .set(auth(candidateToken))
        .expect(404);
    });

    it('should reject deleting a photo when no photo exists', async () => {
      await request(app.getHttpServer())
        .delete(baseUrl)
        .set(auth(candidateToken))
        .expect(404);
    });
  });

  describe('Candidate profile integration', () => {
    it('should expose the photo URL in the candidate profile', async () => {
      const photoContent = createPngContent();

      await request(app.getHttpServer())
        .post(baseUrl)
        .set(auth(candidateToken))
        .attach('photo', photoContent, {
          filename: 'candidate-profile.png',
          contentType: 'image/png',
        })
        .expect(201);

      const response = await request(app.getHttpServer())
        .get('/api/v1/candidates/me')
        .set(auth(candidateToken))
        .expect(200);

      expect(response.body.photoUrl).toBe(baseUrl);
    });
  });
});
