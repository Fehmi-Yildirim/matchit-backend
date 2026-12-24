import { Inject, Injectable } from '@nestjs/common';
import {
  EMAIL_PROVIDER,
  EmailMessage,
  EmailProvider,
} from './email-provider.interface';

@Injectable()
export class EmailService {
  constructor(
    @Inject(EMAIL_PROVIDER)
    private readonly provider: EmailProvider,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    await this.provider.send(message);
  }
}
