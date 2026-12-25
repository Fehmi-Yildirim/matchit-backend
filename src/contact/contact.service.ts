import {
  Injectable,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailService } from '../email/email.service';
import { ContactRequestType, CreateContactDto } from './dto/create-contact.dto';

const REQUEST_TYPE_LABELS: Record<ContactRequestType, string> = {
  [ContactRequestType.COMMERCIAL]: 'Commercial',
  [ContactRequestType.NON_COMMERCIAL]: 'Non-commercial',
};

const CATEGORY_LABELS: Record<string, string> = {
  PRODUCT_DEMO: 'Product demo',
  EXTENDED_TRIAL: 'Extended trial',
  PRICING: 'Pricing',
  PURCHASE: 'Purchase',
  PARTNERSHIP: 'Partnership',
  TECHNICAL_SUPPORT: 'Technical support',
  ACCOUNT_ISSUE: 'Account issue',
  FEEDBACK: 'Feedback',
  GENERAL: 'General inquiry',
  PRIVACY: 'Privacy',
};

const COMPANY_SIZE_LABELS: Record<string, string> = {
  '1-10': '1-10 employees',
  '11-50': '11-50 employees',
  '51-200': '51-200 employees',
  '200+': '200+ employees',
};

const NEXT_STEP_LABELS: Record<string, string> = {
  DEMO: 'Product demo',
  TRIAL: 'Trial',
  PRICING_PROPOSAL: 'Pricing proposal',
  CONTACT: 'Personal contact',
};

@Injectable()
export class ContactService {
  private readonly logger = new Logger(ContactService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
  ) {}

  async submit(dto: CreateContactDto): Promise<{ message: string }> {
    const applicationName = this.configService.get<string>(
      'CONTACT_APPLICATION_NAME',
    );
    const recipient = this.configService.get<string>('CONTACT_EMAIL_TO');

    if (!applicationName || !recipient) {
      this.logger.error('Contact module configuration is incomplete.');
      throw new ServiceUnavailableException(
        'Contact requests are temporarily unavailable.',
      );
    }

    const requestTypeLabel = REQUEST_TYPE_LABELS[dto.requestType];
    const categoryLabel = CATEGORY_LABELS[dto.category];

    const companySizeLabel = dto.companySize
      ? COMPANY_SIZE_LABELS[dto.companySize]
      : '';

    const desiredNextStepLabel = dto.desiredNextStep
      ? NEXT_STEP_LABELS[dto.desiredNextStep]
      : '';

    const commercialDetails =
      dto.requestType === ContactRequestType.COMMERCIAL
        ? `
          <h3>Company details</h3>
          <p><strong>Company:</strong> ${this.escapeHtml(dto.companyName ?? '')}</p>
          <p><strong>Company size:</strong> ${this.escapeHtml(companySizeLabel)}</p>
          <p><strong>Desired next step:</strong> ${this.escapeHtml(desiredNextStepLabel)}</p>
        `
        : '';

    const html = `
      <h2>New contact request</h2>
      <p><strong>Application:</strong> ${this.escapeHtml(applicationName)}</p>
      <p><strong>Request type:</strong> ${this.escapeHtml(requestTypeLabel)}</p>
      <p><strong>Category:</strong> ${this.escapeHtml(categoryLabel)}</p>
      <p><strong>Name:</strong> ${this.escapeHtml(dto.name)}</p>
      <p><strong>Email:</strong> ${this.escapeHtml(dto.email)}</p>
      <p><strong>Subject:</strong> ${this.escapeHtml(dto.subject)}</p>
      ${commercialDetails}
      <h3>Message</h3>
      <p>${this.escapeHtml(dto.message).replace(/\n/g, '<br>')}</p>
    `;

    const text = [
      'New contact request',
      `Application: ${applicationName}`,
      `Request type: ${requestTypeLabel}`,
      `Category: ${categoryLabel}`,
      `Name: ${dto.name}`,
      `Email: ${dto.email}`,
      `Subject: ${dto.subject}`,
      ...(dto.requestType === ContactRequestType.COMMERCIAL
        ? [
            `Company: ${dto.companyName ?? ''}`,
            `Company size: ${companySizeLabel}`,
            `Desired next step: ${desiredNextStepLabel}`,
          ]
        : []),
      '',
      'Message:',
      dto.message,
    ].join('\n');

    try {
      await this.emailService.send({
        to: recipient,
        subject: `[${applicationName}] ${dto.subject}`,
        html,
        text,
      });
    } catch (error) {
      this.logger.error(
        'Failed to send contact request email.',
        error instanceof Error ? error.stack : undefined,
      );

      throw new InternalServerErrorException(
        'Unable to submit contact request.',
      );
    }

    return {
      message: 'Your contact request has been submitted successfully.',
    };
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (character) => {
      const entities: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      };

      return entities[character];
    });
  }
}
