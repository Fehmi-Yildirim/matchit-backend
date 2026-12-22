import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EMAIL_PROVIDER } from './email-provider.interface';
import { EmailService } from './email.service';
import { ResendEmailProvider } from './providers/resend-email.provider';

@Module({
  imports: [ConfigModule],
  providers: [
    EmailService,
    {
      provide: EMAIL_PROVIDER,
      useClass: ResendEmailProvider,
    },
  ],
  exports: [EmailService],
})
export class EmailModule {}
