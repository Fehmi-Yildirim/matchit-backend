/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */

import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createTestApp } from './helpers/create-test-app';

describe('18 - User lifecycle (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let userId: string;
  let userEmail: string;

  const password = 'Lifecycle12345!';

  beforeAll(async () => {
    app = await createTestApp();

    const loginResponse = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@example.com',
        password: 'Admin12345!',
      })
      .expect(201);

    adminToken = loginResponse.body.accessToken;

    userEmail = `lifecycle-${Date.now()}@example.com`;

    const createResponse = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        email: userEmail,
        password,
        firstName: 'Lifecycle',
        lastName: 'Test',
        role: 'CANDIDATE',
        status: 'ACTIVE',
      })
      .expect(201);

    userId = createResponse.body.id;
    expect(userId).toEqual(expect.any(String));
  });

  it('should deactivate a user and set status to INACTIVE', async () => {
    const response = await request(app.getHttpServer())
      .patch(`/api/v1/users/${userId}/deactivate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body).toMatchObject({
      id: userId,
      email: userEmail,
      status: 'INACTIVE',
    });
  });

  it('should prevent an inactive user from logging in', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: userEmail,
        password,
      })
      .expect(401);
  });

  it('should reactivate a user and set status to ACTIVE', async () => {
    const response = await request(app.getHttpServer())
      .patch(`/api/v1/users/${userId}/reactivate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body).toMatchObject({
      id: userId,
      email: userEmail,
      status: 'ACTIVE',
    });
  });

  it('should allow a reactivated user to log in', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: userEmail,
        password,
      })
      .expect(201);

    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(response.body.user).toMatchObject({
      email: userEmail,
      status: 'ACTIVE',
    });
  });

  it('should permanently delete a user without dependent records', async () => {
    const response = await request(app.getHttpServer())
      .delete(`/api/v1/users/${userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    expect(response.body).toMatchObject({
      id: userId,
      email: userEmail,
    });

    await request(app.getHttpServer())
      .get(`/api/v1/users/${userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(404);
  });

  afterAll(async () => {
    await app.close();
  });
});
