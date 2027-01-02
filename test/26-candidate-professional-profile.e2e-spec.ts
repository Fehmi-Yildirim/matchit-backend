/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */

import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/database/prisma.service';
import * as argon2 from 'argon2';
import request from 'supertest';
import { createTestApp } from './helpers/create-test-app';

interface LoginResponse {
  accessToken: string;
}

describe('26 - Candidate Professional Profile (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let candidateToken: string;
  let secondCandidateToken: string;
  let recruiterToken: string;

  let candidateId: string;

  const baseUrl = '/api/v1/candidates/me';

  const auth = (token: string) => ({
    Authorization: `Bearer ${token}`,
  });

  beforeAll(async () => {
    app = await createTestApp();
    prisma = app.get(PrismaService);

    const password = 'TestPassword123!';
    const passwordHash = await argon2.hash(password);
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const candidateEmail = `e2e-professional-candidate-${suffix}@matchit.test`;
    const secondCandidateEmail = `e2e-professional-second-${suffix}@matchit.test`;
    const recruiterEmail = `e2e-professional-recruiter-${suffix}@matchit.test`;

    const candidate = await prisma.user.create({
      data: {
        email: candidateEmail,
        passwordHash,
        firstName: 'E2E',
        lastName: 'Candidate',
        role: 'CANDIDATE',
        status: 'ACTIVE',
      },
    });

    await prisma.user.create({
      data: {
        email: secondCandidateEmail,
        passwordHash,
        firstName: 'E2E',
        lastName: 'Second Candidate',
        role: 'CANDIDATE',
        status: 'ACTIVE',
      },
    });

    await prisma.user.create({
      data: {
        email: recruiterEmail,
        passwordHash,
        firstName: 'E2E',
        lastName: 'Recruiter',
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
    secondCandidateToken = await login(secondCandidateEmail);
    recruiterToken = await login(recruiterEmail);

    const candidateProfile = await request(app.getHttpServer())
      .post('/api/v1/candidates')
      .set(auth(candidateToken))
      .send({})
      .expect(201);

    candidateId = candidateProfile.body.id;

    await request(app.getHttpServer())
      .post('/api/v1/candidates')
      .set(auth(secondCandidateToken))
      .send({})
      .expect(201);

    expect(candidate.id).toBeDefined();
    expect(candidateId).toBeDefined();
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.candidate.deleteMany({
        where: {
          user: {
            email: {
              startsWith: 'e2e-professional-',
            },
          },
        },
      });

      await prisma.user.deleteMany({
        where: {
          email: {
            startsWith: 'e2e-professional-',
          },
        },
      });
    }

    if (app) {
      await app.close();
    }
  });

  describe('Authentication and authorization', () => {
    it('should reject requests without authentication', async () => {
      await request(app.getHttpServer())
        .get(`${baseUrl}/professional-profile`)
        .expect(401);
    });

    it('should reject recruiter access', async () => {
      await request(app.getHttpServer())
        .get(`${baseUrl}/professional-profile`)
        .set(auth(recruiterToken))
        .expect(403);
    });
  });

  describe('Professional profile overview', () => {
    it('should return the candidate professional profile', async () => {
      const response = await request(app.getHttpServer())
        .get(`${baseUrl}/professional-profile`)
        .set(auth(candidateToken))
        .expect(200);

      expect(response.body).toHaveProperty('workExperiences');
      expect(response.body).toHaveProperty('educations');
      expect(response.body).toHaveProperty('certifications');
      expect(response.body).toHaveProperty('languages');
    });

    it('should return only the authenticated candidate data', async () => {
      const response = await request(app.getHttpServer())
        .get(`${baseUrl}/professional-profile`)
        .set(auth(secondCandidateToken))
        .expect(200);

      expect(response.body.workExperiences).toEqual([]);
      expect(response.body.educations).toEqual([]);
      expect(response.body.certifications).toEqual([]);
      expect(response.body.languages).toEqual([]);
    });
  });

  describe('Work experiences', () => {
    const endpoint = `${baseUrl}/work-experiences`;

    const workExperience = {
      translations: [
        {
          locale: 'nl',
          jobTitle: 'Software Developer',
          companyName: 'MatchIT Test Company',
          description: 'E2E test werkervaring',
        },
        {
          locale: 'en',
          jobTitle: 'Software Developer',
          companyName: 'MatchIT Test Company',
          description: 'E2E test work experience',
        },
      ],
      startDate: '2022-01-01',
      endDate: '2023-12-31',
      isCurrent: false,
    };

    it('should create a work experience', async () => {
      const response = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(workExperience)
        .expect(201);

      expect(response.body.id).toBeDefined();
      expect(response.body.translations).toHaveLength(2);
      expect(response.body.translations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            locale: 'nl',
            jobTitle: 'Software Developer',
            companyName: 'MatchIT Test Company',
          }),
          expect.objectContaining({
            locale: 'en',
            jobTitle: 'Software Developer',
            companyName: 'MatchIT Test Company',
          }),
        ]),
      );
    });

    it('should retrieve work experiences through the professional profile', async () => {
      await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(workExperience)
        .expect(201);

      const response = await request(app.getHttpServer())
        .get(`${baseUrl}/professional-profile`)
        .set(auth(candidateToken))
        .expect(200);

      expect(response.body.workExperiences.length).toBeGreaterThan(0);
      expect(response.body.workExperiences[0].translations).toBeDefined();
    });

    it('should update a work experience', async () => {
      const created = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(workExperience)
        .expect(201);

      const response = await request(app.getHttpServer())
        .patch(`${endpoint}/${created.body.id}`)
        .set(auth(candidateToken))
        .send({
          translations: [
            {
              locale: 'nl',
              jobTitle: 'Senior Software Developer',
              companyName: 'MatchIT Test Company',
              description: 'Bijgewerkte werkervaring',
            },
            {
              locale: 'en',
              jobTitle: 'Senior Software Developer',
              companyName: 'MatchIT Test Company',
              description: 'Updated work experience',
            },
          ],
        })
        .expect(200);

      expect(response.body.translations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            locale: 'nl',
            jobTitle: 'Senior Software Developer',
          }),
          expect.objectContaining({
            locale: 'en',
            jobTitle: 'Senior Software Developer',
          }),
        ]),
      );
    });

    it('should delete a work experience', async () => {
      const created = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(workExperience)
        .expect(201);

      await request(app.getHttpServer())
        .delete(`${endpoint}/${created.body.id}`)
        .set(auth(candidateToken))
        .expect(200);
    });

    it('should prevent another candidate from updating a work experience', async () => {
      const created = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(workExperience)
        .expect(201);

      await request(app.getHttpServer())
        .patch(`${endpoint}/${created.body.id}`)
        .set(auth(secondCandidateToken))
        .send({
          translations: [
            {
              locale: 'nl',
              jobTitle: 'Unauthorized update',
              companyName: 'Unauthorized Company',
            },
          ],
        })
        .expect(404);
    });

    it('should reject an invalid work experience date range', async () => {
      await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send({
          ...workExperience,
          startDate: '2024-01-01',
          endDate: '2022-01-01',
        })
        .expect(409);
    });
  });

  describe('Education', () => {
    const endpoint = `${baseUrl}/educations`;

    const education = {
      institutionName: 'E2E University',
      degree: 'Bachelor',
      fieldOfStudy: 'Computer Science',
      startDate: '2019-09-01',
      endDate: '2023-06-30',
      description: 'E2E test education',
    };

    it('should create an education record', async () => {
      const response = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(education)
        .expect(201);

      expect(response.body.id).toBeDefined();
      expect(response.body.institutionName).toBe(education.institutionName);
    });

    it('should update an education record', async () => {
      const created = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(education)
        .expect(201);

      const response = await request(app.getHttpServer())
        .patch(`${endpoint}/${created.body.id}`)
        .set(auth(candidateToken))
        .send({ degree: 'Master' })
        .expect(200);

      expect(response.body.degree).toBe('Master');
    });

    it('should delete an education record', async () => {
      const created = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(education)
        .expect(201);

      await request(app.getHttpServer())
        .delete(`${endpoint}/${created.body.id}`)
        .set(auth(candidateToken))
        .expect(200);
    });

    it('should prevent another candidate from updating an education record', async () => {
      const created = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(education)
        .expect(201);

      await request(app.getHttpServer())
        .patch(`${endpoint}/${created.body.id}`)
        .set(auth(secondCandidateToken))
        .send({ degree: 'Unauthorized' })
        .expect(404);
    });
  });

  describe('Certifications', () => {
    const endpoint = `${baseUrl}/certifications`;

    const certification = {
      name: 'AWS Certified Developer',
      issuingOrganization: 'Amazon Web Services',
      issueDate: '2023-01-01',
      expirationDate: '2026-01-01',
      credentialId: 'E2E-AWS-12345',
      credentialUrl: 'https://example.com/certificate',
    };

    it('should create a certification', async () => {
      const response = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(certification)
        .expect(201);

      expect(response.body.id).toBeDefined();
      expect(response.body.name).toBe(certification.name);
      expect(response.body.issuingOrganization).toBe(
        certification.issuingOrganization,
      );
    });

    it('should update a certification', async () => {
      const created = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(certification)
        .expect(201);

      const response = await request(app.getHttpServer())
        .patch(`${endpoint}/${created.body.id}`)
        .set(auth(candidateToken))
        .send({ name: 'AWS Certified Developer - Updated' })
        .expect(200);

      expect(response.body.name).toBe('AWS Certified Developer - Updated');
    });

    it('should delete a certification', async () => {
      const created = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(certification)
        .expect(201);

      await request(app.getHttpServer())
        .delete(`${endpoint}/${created.body.id}`)
        .set(auth(candidateToken))
        .expect(200);
    });

    it('should prevent another candidate from updating a certification', async () => {
      const created = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(certification)
        .expect(201);

      await request(app.getHttpServer())
        .patch(`${endpoint}/${created.body.id}`)
        .set(auth(secondCandidateToken))
        .send({ name: 'Unauthorized certification' })
        .expect(404);
    });
  });

  describe('Languages', () => {
    const endpoint = `${baseUrl}/languages`;

    it('should create a language', async () => {
      const response = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send({
          language: 'Dutch',
          proficiency: 'FLUENT',
        })
        .expect(201);

      expect(response.body.id).toBeDefined();
      expect(response.body.language).toBe('Dutch');
      expect(response.body.proficiency).toBe('FLUENT');
    });

    it('should update language proficiency', async () => {
      const created = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send({
          language: 'English',
          proficiency: 'PROFESSIONAL',
        })
        .expect(201);

      const response = await request(app.getHttpServer())
        .patch(`${endpoint}/${created.body.id}`)
        .set(auth(candidateToken))
        .send({ proficiency: 'NATIVE' })
        .expect(200);

      expect(response.body.proficiency).toBe('NATIVE');
    });

    it('should delete a language', async () => {
      const created = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send({
          language: 'German',
          proficiency: 'BASIC',
        })
        .expect(201);

      await request(app.getHttpServer())
        .delete(`${endpoint}/${created.body.id}`)
        .set(auth(candidateToken))
        .expect(200);
    });

    it('should reject duplicate languages for the same candidate', async () => {
      const language = {
        language: 'French',
        proficiency: 'CONVERSATIONAL',
      };

      await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(language)
        .expect(201);

      await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send(language)
        .expect(409);
    });

    it('should prevent another candidate from updating a language', async () => {
      const created = await request(app.getHttpServer())
        .post(endpoint)
        .set(auth(candidateToken))
        .send({
          language: 'Spanish',
          proficiency: 'BASIC',
        })
        .expect(201);

      await request(app.getHttpServer())
        .patch(`${endpoint}/${created.body.id}`)
        .set(auth(secondCandidateToken))
        .send({ proficiency: 'FLUENT' })
        .expect(404);
    });
  });
});
