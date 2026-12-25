import {
  Injectable,
  InternalServerErrorException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailService } from '../email/email.service';
import { ContactRequestType, CreateContactDto } from './dto/create-contact.dto';

type ContactEmailTranslations = {
  requestTypes: Record<ContactRequestType, string>;
  categories: Record<string, string>;
  companySizes: Record<string, string>;
  nextSteps: Record<string, string>;
  headings: {
    title: string;
    application: string;
    requestType: string;
    category: string;
    name: string;
    email: string;
    subject: string;
    companyDetails: string;
    company: string;
    companySize: string;
    desiredNextStep: string;
    message: string;
  };
};

const EMAIL_TRANSLATIONS: Record<'en' | 'nl', ContactEmailTranslations> = {
  en: {
    requestTypes: {
      [ContactRequestType.COMMERCIAL]: 'Commercial',
      [ContactRequestType.NON_COMMERCIAL]: 'Non-commercial',
    },
    categories: {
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
    },
    companySizes: {
      '1-10': '1-10 employees',
      '11-50': '11-50 employees',
      '51-200': '51-200 employees',
      '200+': '200+ employees',
    },
    nextSteps: {
      DEMO: 'Product demo',
      TRIAL: 'Trial',
      PRICING_PROPOSAL: 'Pricing proposal',
      CONTACT: 'Personal contact',
    },
    headings: {
      title: 'New contact request',
      application: 'Application',
      requestType: 'Request type',
      category: 'Category',
      name: 'Name',
      email: 'Email',
      subject: 'Subject',
      companyDetails: 'Company details',
      company: 'Company',
      companySize: 'Company size',
      desiredNextStep: 'Desired next step',
      message: 'Message',
    },
  },
  nl: {
    requestTypes: {
      [ContactRequestType.COMMERCIAL]: 'Commercieel',
      [ContactRequestType.NON_COMMERCIAL]: 'Niet-commercieel',
    },
    categories: {
      PRODUCT_DEMO: 'Productdemonstratie',
      EXTENDED_TRIAL: 'Uitgebreide proefperiode',
      PRICING: 'Prijzen',
      PURCHASE: 'Aankoop',
      PARTNERSHIP: 'Partnerschap',
      TECHNICAL_SUPPORT: 'Technische ondersteuning',
      ACCOUNT_ISSUE: 'Accountprobleem',
      FEEDBACK: 'Feedback',
      GENERAL: 'Algemene vraag',
      PRIVACY: 'Privacy',
    },
    companySizes: {
      '1-10': '1-10 medewerkers',
      '11-50': '11-50 medewerkers',
      '51-200': '51-200 medewerkers',
      '200+': '200+ medewerkers',
    },
    nextSteps: {
      DEMO: 'Productdemonstratie',
      TRIAL: 'Proefperiode',
      PRICING_PROPOSAL: 'Prijsvoorstel',
      CONTACT: 'Persoonlijk contact',
    },
    headings: {
      title: 'Nieuw contactverzoek',
      application: 'Applicatie',
      requestType: 'Type verzoek',
      category: 'Categorie',
      name: 'Naam',
      email: 'E-mailadres',
      subject: 'Onderwerp',
      companyDetails: 'Bedrijfsgegevens',
      company: 'Bedrijf',
      companySize: 'Bedrijfsgrootte',
      desiredNextStep: 'Gewenste vervolgstap',
      message: 'Bericht',
    },
  },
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

    const translations = EMAIL_TRANSLATIONS[dto.language];
    const labels = translations.headings;

    const requestTypeLabel = translations.requestTypes[dto.requestType];
    const categoryLabel = translations.categories[dto.category];

    const companySizeLabel = dto.companySize
      ? translations.companySizes[dto.companySize]
      : '';

    const desiredNextStepLabel = dto.desiredNextStep
      ? translations.nextSteps[dto.desiredNextStep]
      : '';

    const commercialDetails =
      dto.requestType === ContactRequestType.COMMERCIAL
        ? `
          <h3>${labels.companyDetails}</h3>
          <p><strong>${labels.company}:</strong> ${this.escapeHtml(dto.companyName ?? '')}</p>
          <p><strong>${labels.companySize}:</strong> ${this.escapeHtml(companySizeLabel)}</p>
          <p><strong>${labels.desiredNextStep}:</strong> ${this.escapeHtml(desiredNextStepLabel)}</p>
        `
        : '';

    const html = `
      <h2>${labels.title}</h2>
      <p><strong>${labels.application}:</strong> ${this.escapeHtml(applicationName)}</p>
      <p><strong>${labels.requestType}:</strong> ${this.escapeHtml(requestTypeLabel)}</p>
      <p><strong>${labels.category}:</strong> ${this.escapeHtml(categoryLabel)}</p>
      <p><strong>${labels.name}:</strong> ${this.escapeHtml(dto.name)}</p>
      <p><strong>${labels.email}:</strong> ${this.escapeHtml(dto.email)}</p>
      <p><strong>${labels.subject}:</strong> ${this.escapeHtml(dto.subject)}</p>
      ${commercialDetails}
      <h3>${labels.message}</h3>
      <p>${this.escapeHtml(dto.message).replace(/\n/g, '<br>')}</p>
    `;

    const text = [
      labels.title,
      `${labels.application}: ${applicationName}`,
      `${labels.requestType}: ${requestTypeLabel}`,
      `${labels.category}: ${categoryLabel}`,
      `${labels.name}: ${dto.name}`,
      `${labels.email}: ${dto.email}`,
      `${labels.subject}: ${dto.subject}`,
      ...(dto.requestType === ContactRequestType.COMMERCIAL
        ? [
            `${labels.company}: ${dto.companyName ?? ''}`,
            `${labels.companySize}: ${companySizeLabel}`,
            `${labels.desiredNextStep}: ${desiredNextStepLabel}`,
          ]
        : []),
      '',
      `${labels.message}:`,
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
