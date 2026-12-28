/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */

import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/database/prisma.service';
import { CloudinaryService } from '../src/cloudinary/cloudinary.service';
import * as argon2 from 'argon2';
import request, { Response } from 'supertest';
import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { createTestApp } from './helpers/create-test-app';

interface LoginResponse {
  accessToken: string;
}

interface StoredPhoto {
  buffer: Buffer;
  mimeType: string;
}

describe('27 - Candidate Photo (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let candidateToken: string;
  let recruiterToken: string;
  let candidateId: string;

  const emailPrefix = 'e2e-candidate-photo-';
  const baseUrl = '/api/v1/candidates/me/photo';

  const storedPhotos = new Map<string, StoredPhoto>();
  let uploadSequence = 0;

  const cloudinaryServiceMock: Pick<
    CloudinaryService,
    'uploadPhoto' | 'getPhoto' | 'deletePhoto'
  > = {
    uploadPhoto: jest.fn((buffer: Buffer, candidateId: string) => {
      uploadSequence += 1;

      const publicId = `matchit/profile-photos/${candidateId}-${uploadSequence}`;

      storedPhotos.set(publicId, {
        buffer: Buffer.from(buffer),
        mimeType: 'image/png',
      });

      return Promise.resolve({ publicId });
    }),

    getPhoto: jest.fn((publicId: string) => {
      const photo = storedPhotos.get(publicId);

      if (!photo) {
        throw new Error('Photo not found');
      }

      return Promise.resolve({
        publicId,
        mimeType: photo.mimeType,
        stream: Readable.from([photo.buffer]),
      });
    }),

    deletePhoto: jest.fn((publicId: string) => {
      storedPhotos.delete(publicId);
      return Promise.resolve();
    }),
  };

  const auth = (token: string) => ({
    Authorization: `Bearer ${token}`,
  });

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
    storedPhotos.clear();
    uploadSequence = 0;

    app = await createTestApp({
      cloudinaryService: cloudinaryServiceMock,
    });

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
    storedPhotos.clear();

    if (prisma) {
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
      expect(candidate?.photoPublicId).toBeNull();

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

      expect(candidate?.photoPath).toBeNull();
      expect(candidate?.photoPublicId).toEqual(expect.any(String));

      if (!candidate?.photoPublicId) {
        throw new Error('Candidate photo public ID was not saved');
      }

      expect(storedPhotos.has(candidate.photoPublicId)).toBe(true);
      expect(cloudinaryServiceMock.uploadPhoto).toHaveBeenCalled();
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

      expect(cloudinaryServiceMock.getPhoto).toHaveBeenCalled();
    });
  });

  describe('Profile photo replacement', () => {
    it('should replace an existing profile photo and remove the old asset', async () => {
      const oldCandidate = await prisma.candidate.findUnique({
        where: {
          id: candidateId,
        },
        select: {
          photoPublicId: true,
        },
      });

      expect(oldCandidate?.photoPublicId).toEqual(expect.any(String));

      if (!oldCandidate?.photoPublicId) {
        throw new Error('Existing candidate photo public ID was not found');
      }

      const oldPublicId = oldCandidate.photoPublicId;

      expect(storedPhotos.has(oldPublicId)).toBe(true);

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
          photoPublicId: true,
          photoPath: true,
        },
      });

      expect(updatedCandidate?.photoPublicId).toEqual(expect.any(String));
      expect(updatedCandidate?.photoPublicId).not.toBe(oldPublicId);
      expect(updatedCandidate?.photoPath).toBeNull();

      expect(storedPhotos.has(oldPublicId)).toBe(false);
      if (!updatedCandidate?.photoPublicId) {
        throw new Error('Updated candidate photo public ID was not saved');
      }

      expect(storedPhotos.has(updatedCandidate.photoPublicId)).toBe(true);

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
    it('should delete the profile photo and its Cloudinary asset', async () => {
      const candidate = await prisma.candidate.findUnique({
        where: {
          id: candidateId,
        },
        select: {
          photoPublicId: true,
        },
      });

      expect(candidate?.photoPublicId).toEqual(expect.any(String));

      if (!candidate?.photoPublicId) {
        throw new Error('Candidate photo public ID was not found');
      }

      const publicId = candidate.photoPublicId;

      expect(storedPhotos.has(publicId)).toBe(true);

      await request(app.getHttpServer())
        .delete(baseUrl)
        .set(auth(candidateToken))
        .expect(200);

      const updatedCandidate = await prisma.candidate.findUnique({
        where: {
          id: candidateId,
        },
      });

      expect(updatedCandidate?.photoPublicId).toBeNull();
      expect(updatedCandidate?.photoPath).toBeNull();
      expect(storedPhotos.has(publicId)).toBe(false);

      expect(cloudinaryServiceMock.deletePhoto).toHaveBeenCalledWith(publicId);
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
