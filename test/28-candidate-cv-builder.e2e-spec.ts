/* eslint-disable @typescript-eslint/no-unsafe-member-access */

import { INestApplication } from '@nestjs/common';
import { PrismaService } from '../src/database/prisma.service';
import * as argon2 from 'argon2';
import request from 'supertest';
import { createTestApp } from './helpers/create-test-app';

interface LoginResponse {
  accessToken: string;
}

describe('28 - Candidate CV Builder (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  let candidateToken: string;
  let secondCandidateToken: string;
  let recruiterToken: string;

  const baseUrl = '/api/v1/candidates/me/cv-builder';
  const profileUrl = '/api/v1/candidates/me';

  const auth = (token: string) => ({
    Authorization: `Bearer ${token}`,
  });

  const binaryParser = (
    response: request.Response,
    callback: (error: Error | null, body?: unknown) => void,
  ): void => {
    const chunks: Buffer[] = [];

    response.on('data', (chunk: Buffer | string) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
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

    const candidateEmail = `e2e-cv-builder-${suffix}@matchit.test`;
    const secondCandidateEmail = `e2e-cv-builder-second-${suffix}@matchit.test`;
    const recruiterEmail = `e2e-cv-builder-recruiter-${suffix}@matchit.test`;

    await prisma.user.create({
      data: {
        email: candidateEmail,
        passwordHash,
        firstName: 'CV',
        lastName: 'Candidate',
        role: 'CANDIDATE',
        status: 'ACTIVE',
      },
    });

    await prisma.user.create({
      data: {
        email: secondCandidateEmail,
        passwordHash,
        firstName: 'Second',
        lastName: 'Candidate',
        role: 'CANDIDATE',
        status: 'ACTIVE',
      },
    });

    await prisma.user.create({
      data: {
        email: recruiterEmail,
        passwordHash,
        firstName: 'CV',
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

    await request(app.getHttpServer())
      .post('/api/v1/candidates')
      .set(auth(candidateToken))
      .send({})
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/candidates')
      .set(auth(secondCandidateToken))
      .send({})
      .expect(201);
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.candidate.deleteMany({
        where: {
          user: {
            email: {
              startsWith: 'e2e-cv-builder-',
            },
          },
        },
      });

      await prisma.user.deleteMany({
        where: {
          email: {
            startsWith: 'e2e-cv-builder-',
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
      await request(app.getHttpServer()).get(baseUrl).expect(401);
    });

    it('should reject recruiter access', async () => {
      await request(app.getHttpServer())
        .get(baseUrl)
        .set(auth(recruiterToken))
        .expect(403);
    });

    it('should reject unauthenticated preview requests', async () => {
      await request(app.getHttpServer())
        .post(`${baseUrl}/preview`)
        .send({})
        .expect(401);
    });

    it('should reject unauthenticated PDF generation requests', async () => {
      await request(app.getHttpServer())
        .post(`${baseUrl}/generate`)
        .send({})
        .expect(401);
    });
  });

  describe('CV builder data', () => {
    it('should return the candidate profile and available templates', async () => {
      const response = await request(app.getHttpServer())
        .get(baseUrl)
        .set(auth(candidateToken))
        .expect(200);

      expect(response.body).toHaveProperty('profile');
      expect(response.body).toHaveProperty('templates');

      expect(response.body.profile.personalInfo.firstName).toBe('CV');
      expect(response.body.profile.personalInfo.lastName).toBe('Candidate');

      const expectedTemplates = [
        'modern',
        'executive',
        'minimal',
        'creative',
        'professional',
        'elegant',
      ];

      expect(response.body.templates).toHaveLength(6);

      for (const id of expectedTemplates) {
        expect(response.body.templates).toEqual(
          expect.arrayContaining([expect.objectContaining({ id })]),
        );
      }
    });

    it('should return only the authenticated candidate profile', async () => {
      const response = await request(app.getHttpServer())
        .get(baseUrl)
        .set(auth(secondCandidateToken))
        .expect(200);

      expect(response.body.profile.personalInfo.firstName).toBe('Second');
      expect(response.body.profile.personalInfo.lastName).toBe('Candidate');

      expect(response.body.profile.workExperiences).toEqual([]);
      expect(response.body.profile.educations).toEqual([]);
      expect(response.body.profile.certifications).toEqual([]);
      expect(response.body.profile.languages).toEqual([]);
    });
  });

  describe('CV preview', () => {
    it('should generate a preview using the default template and sections', async () => {
      const response = await request(app.getHttpServer())
        .post(`${baseUrl}/preview`)
        .set(auth(candidateToken))
        .send({})
        .expect(201);

      expect(response.body.template).toHaveProperty('id', 'modern');
      expect(response.body.sections).toEqual([
        'summary',
        'experience',
        'education',
        'skills',
        'certifications',
        'languages',
      ]);

      expect(response.body.personalInfo.firstName).toBe('CV');
    });

    it('should apply the selected template and section order', async () => {
      const response = await request(app.getHttpServer())
        .post(`${baseUrl}/preview`)
        .set(auth(candidateToken))
        .send({
          template: 'professional',
          sections: ['experience', 'education', 'summary'],
        })
        .expect(201);

      expect(response.body.template.id).toBe('professional');
      expect(response.body.sections).toEqual([
        'experience',
        'education',
        'summary',
      ]);
    });

    it('should apply content overrides without changing the original profile', async () => {
      const originalExperience = {
        translations: [
          {
            locale: 'nl',
            jobTitle: 'Software Developer',
            companyName: 'Original Company',
            description: 'Originele werkervaring',
          },
          {
            locale: 'en',
            jobTitle: 'Software Developer',
            companyName: 'Original Company',
            description: 'Original work experience',
          },
        ],
        startDate: '2022-01-01',
        endDate: '2023-12-31',
        isCurrent: false,
      };

      await request(app.getHttpServer())
        .post(`${profileUrl}/work-experiences`)
        .set(auth(candidateToken))
        .send(originalExperience)
        .expect(201);

      const preview = await request(app.getHttpServer())
        .post(`${baseUrl}/preview`)
        .set(auth(candidateToken))
        .send({
          template: 'minimal',
          sections: ['summary', 'experience'],
          content: {
            headline: 'Overridden Headline',
            summary: 'Overridden professional summary',
            experience: [
              {
                jobTitle: 'Senior Software Developer',
                companyName: 'Override Company',
                description: 'Overridden work experience',
              },
            ],
          },
        })
        .expect(201);

      expect(preview.body.template.id).toBe('minimal');
      expect(preview.body.headline).toBe('Overridden Headline');
      expect(preview.body.summary).toBe('Overridden professional summary');

      expect(preview.body.workExperiences).toEqual([
        expect.objectContaining({
          jobTitle: 'Senior Software Developer',
          companyName: 'Override Company',
          description: 'Overridden work experience',
        }),
      ]);

      const profile = await request(app.getHttpServer())
        .get(`${profileUrl}/professional-profile`)
        .set(auth(candidateToken))
        .expect(200);

      expect(profile.body.workExperiences).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            translations: expect.arrayContaining([
              expect.objectContaining({
                locale: 'nl',
                jobTitle: 'Software Developer',
                companyName: 'Original Company',
                description: 'Originele werkervaring',
              }),
              expect.objectContaining({
                locale: 'en',
                jobTitle: 'Software Developer',
                companyName: 'Original Company',
                description: 'Original work experience',
              }),
            ]) as unknown,
          }),
        ]),
      );

      expect(profile.body.workExperiences).not.toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            translations: expect.arrayContaining([
              expect.objectContaining({
                jobTitle: 'Senior Software Developer',
                companyName: 'Override Company',
              }),
            ]) as unknown,
          }),
        ]),
      );
    });

    it('should reject an unsupported template', async () => {
      await request(app.getHttpServer())
        .post(`${baseUrl}/preview`)
        .set(auth(candidateToken))
        .send({
          template: 'unsupported-template',
        })
        .expect(400);
    });

    it('should reject invalid section identifiers', async () => {
      await request(app.getHttpServer())
        .post(`${baseUrl}/preview`)
        .set(auth(candidateToken))
        .send({
          sections: ['invalid-section'],
        })
        .expect(400);
    });

    it('should reject duplicate sections', async () => {
      await request(app.getHttpServer())
        .post(`${baseUrl}/preview`)
        .set(auth(candidateToken))
        .send({
          sections: ['summary', 'summary'],
        })
        .expect(400);
    });
  });

  describe('PDF generation', () => {
    it.each([
      'modern',
      'executive',
      'minimal',
      'creative',
      'professional',
      'elegant',
    ])(
      'should generate a valid PDF using the %s template',
      async (template) => {
        const response = await request(app.getHttpServer())
          .post(`${baseUrl}/generate`)
          .set(auth(candidateToken))
          .send({
            template,
            sections: ['summary', 'experience'],
          })
          .buffer(true)
          .parse(binaryParser)
          .expect(201);

        expect(response.headers['content-type']).toContain('application/pdf');

        const pdfBody = response.body as Buffer;

        expect(Buffer.isBuffer(pdfBody)).toBe(true);
        expect(pdfBody.subarray(0, 5).toString()).toBe('%PDF-');
        expect(pdfBody.length).toBeGreaterThan(100);
      },
    );

    it('should generate a valid PDF document', async () => {
      const response = await request(app.getHttpServer())
        .post(`${baseUrl}/generate`)
        .set(auth(candidateToken))
        .send({
          template: 'modern',
          sections: ['summary', 'experience'],
        })
        .buffer(true)
        .parse(binaryParser)
        .expect(201);

      expect(response.headers['content-type']).toContain('application/pdf');

      expect(response.headers['content-disposition']).toContain('attachment');

      expect(Buffer.isBuffer(response.body)).toBe(true);
      const pdfBody = response.body as Buffer;
      expect(pdfBody.subarray(0, 5).toString()).toBe('%PDF-');
      expect(pdfBody.length).toBeGreaterThan(100);
    });

    it('should generate a PDF using content overrides', async () => {
      const response = await request(app.getHttpServer())
        .post(`${baseUrl}/generate`)
        .set(auth(candidateToken))
        .send({
          template: 'professional',
          sections: ['summary'],
          content: {
            headline: 'PDF Override Headline',
            summary: 'PDF Override Summary',
          },
        })
        .buffer(true)
        .parse(binaryParser)
        .expect(201);

      expect(response.headers['content-type']).toContain('application/pdf');

      expect(Buffer.isBuffer(response.body)).toBe(true);
      const pdfBody = response.body as Buffer;
      expect(pdfBody.subarray(0, 5).toString()).toBe('%PDF-');
    });

    it('should reject recruiter PDF generation requests', async () => {
      await request(app.getHttpServer())
        .post(`${baseUrl}/generate`)
        .set(auth(recruiterToken))
        .send({})
        .expect(403);
    });
  });
});
