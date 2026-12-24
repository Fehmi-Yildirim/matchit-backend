import {
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EmailService } from '../email/email.service';
import {
  CommercialContactCategory,
  CompanySize,
  ContactRequestType,
  CreateContactDto,
  DesiredNextStep,
} from './dto/create-contact.dto';
import { ContactService } from './contact.service';

describe('ContactService', () => {
  let service: ContactService;
  let emailService: jest.Mocked<Pick<EmailService, 'send'>>;
  let configService: jest.Mocked<Pick<ConfigService, 'get'>>;

  const commercialRequest: CreateContactDto = {
    applicationName: 'MatchIT Classic',
    requestType: ContactRequestType.COMMERCIAL,
    category: CommercialContactCategory.PRODUCT_DEMO,
    name: 'John Doe',
    email: 'john@example.com',
    subject: 'Product demonstration',
    message: 'I would like to schedule a product demonstration.',
    companyName: 'Example Company',
    companySize: CompanySize.ELEVEN_TO_FIFTY,
    desiredNextStep: DesiredNextStep.DEMO,
  };

  beforeEach(() => {
    emailService = {
      send: jest.fn().mockResolvedValue(undefined),
    };

    configService = {
      get: jest.fn().mockReturnValue('contact@example.com'),
    };

    service = new ContactService(
      configService as unknown as ConfigService,
      emailService as unknown as EmailService,
    );
  });

  it('should send a commercial contact request', async () => {
    await expect(service.submit(commercialRequest)).resolves.toEqual({
      message: 'Your contact request has been submitted successfully.',
    });

    expect(emailService.send).toHaveBeenCalledTimes(1);
    expect(emailService.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'contact@example.com',
        subject: '[MatchIT Classic] Product demonstration',
      }),
    );
  });

  it('should include commercial details in the email', async () => {
    await service.submit(commercialRequest);

    const email = emailService.send.mock.calls[0][0];

    expect(email.text).toContain('Company: Example Company');
    expect(email.text).toContain('Company size: 11-50');
    expect(email.text).toContain('Desired next step: DEMO');
  });

  it('should escape HTML content in the email', async () => {
    await service.submit({
      ...commercialRequest,
      name: '<script>alert("test")</script>',
    });

    const email = emailService.send.mock.calls[0][0];

    expect(email.html).not.toContain('<script>');
    expect(email.html).toContain('&lt;script&gt;');
  });

  it('should reject submissions when the recipient is not configured', async () => {
    configService.get.mockReturnValue(undefined);

    await expect(service.submit(commercialRequest)).rejects.toThrow(
      ServiceUnavailableException,
    );

    expect(emailService.send).not.toHaveBeenCalled();
  });

  it('should return an error when email delivery fails', async () => {
    emailService.send.mockRejectedValue(new Error('Email delivery failed'));

    await expect(service.submit(commercialRequest)).rejects.toThrow(
      InternalServerErrorException,
    );
  });
});
