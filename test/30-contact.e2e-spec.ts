import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { EmailProvider } from '../src/email/email-provider.interface';
import { createTestApp } from './helpers/create-test-app';

describe('Contact endpoint (e2e)', () => {
  let app: INestApplication;

  const sendEmail = jest.fn().mockResolvedValue(undefined);

  const emailProvider: EmailProvider = {
    send: sendEmail,
  };

  beforeAll(async () => {
    process.env.CONTACT_EMAIL_TO = 'contact@example.com';
    process.env.CONTACT_APPLICATION_NAME = 'MatchIT Classic';

    app = await createTestApp({
      emailProvider,
      disableRateLimit: true,
    });
  });

  beforeEach(() => {
    sendEmail.mockClear();
  });

  afterAll(async () => {
    await app.close();
  });

  it('should accept a public commercial contact request', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/contact')
      .send({
        requestType: 'COMMERCIAL',
        language: 'en',
        category: 'PRODUCT_DEMO',
        name: 'John Doe',
        email: 'john@example.com',
        subject: 'Product demonstration',
        message: 'I would like to schedule a product demonstration.',
        companyName: 'Example Company',
        companySize: '11-50',
        desiredNextStep: 'DEMO',
      })
      .expect(201)
      .expect({
        message: 'Your contact request has been submitted successfully.',
      });

    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'contact@example.com',
        subject: '[MatchIT Classic] Product demonstration',
      }),
    );
  });

  it('should accept a public non-commercial contact request', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/contact')
      .send({
        requestType: 'NON_COMMERCIAL',
        language: 'en',
        category: 'TECHNICAL_SUPPORT',
        name: 'Jane Doe',
        email: 'jane@example.com',
        subject: 'Technical support',
        message: 'I need help with my account.',
      })
      .expect(201);

    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it('should reject a category that does not match the request type', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/contact')
      .send({
        requestType: 'NON_COMMERCIAL',
        language: 'en',
        category: 'PRODUCT_DEMO',
        name: 'John Doe',
        email: 'john@example.com',
        subject: 'Product demonstration',
        message: 'I would like to schedule a product demonstration.',
      })
      .expect(400);

    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('should reject unknown request properties', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/contact')
      .send({
        requestType: 'NON_COMMERCIAL',
        language: 'en',
        category: 'GENERAL',
        name: 'John Doe',
        email: 'john@example.com',
        subject: 'General question',
        message: 'I have a general question.',
        unexpectedField: 'not allowed',
      })
      .expect(400);

    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('should reject a client-supplied application name', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/contact')
      .send({
        applicationName: 'Another Application',
        requestType: 'NON_COMMERCIAL',
        language: 'en',
        category: 'GENERAL',
        name: 'Jane Doe',
        email: 'jane@example.com',
        subject: 'General question',
        message: 'I have a general question about the application.',
      })
      .expect(400);

    expect(sendEmail).not.toHaveBeenCalled();
  });
});
