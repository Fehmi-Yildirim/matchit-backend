import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AppModule } from '../../src/app.module';
import {
  EMAIL_PROVIDER,
  EmailProvider,
} from '../../src/email/email-provider.interface';

interface CreateTestAppOptions {
  disableRateLimit?: boolean;
  emailProvider?: EmailProvider;
}

export async function createTestApp(
  options: CreateTestAppOptions = {},
): Promise<INestApplication> {
  const testingModule = Test.createTestingModule({
    imports: [AppModule],
  });

  if (options.disableRateLimit) {
    testingModule.overrideGuard(ThrottlerGuard).useValue({
      canActivate: () => true,
    });
  }

  if (options.emailProvider) {
    testingModule
      .overrideProvider(EMAIL_PROVIDER)
      .useValue(options.emailProvider);
  }

  const moduleFixture = await testingModule.compile();
  const app = moduleFixture.createNestApplication();

  app.setGlobalPrefix('api/v1');

  app.enableCors({
    origin: process.env.CORS_ORIGIN ?? 'http://localhost:3000',
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  await app.init();

  return app;
}
