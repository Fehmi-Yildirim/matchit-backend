import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  CommercialContactCategory,
  CompanySize,
  ContactRequestType,
  CreateContactDto,
  DesiredNextStep,
  NonCommercialContactCategory,
} from './create-contact.dto';

describe('CreateContactDto', () => {
  const validCommercialRequest = {
    requestType: ContactRequestType.COMMERCIAL,
    language: 'en',
    category: CommercialContactCategory.PRODUCT_DEMO,
    name: 'John Doe',
    email: 'john@example.com',
    subject: 'Product demonstration',
    message: 'I would like to schedule a product demonstration.',
    companyName: 'Example Company',
    companySize: CompanySize.ELEVEN_TO_FIFTY,
    desiredNextStep: DesiredNextStep.DEMO,
  };

  const validNonCommercialRequest = {
    requestType: ContactRequestType.NON_COMMERCIAL,
    language: 'en',
    category: NonCommercialContactCategory.TECHNICAL_SUPPORT,
    name: 'Jane Doe',
    email: 'jane@example.com',
    subject: 'Technical support',
    message: 'I need help with my account.',
  };

  async function validateDto(payload: Record<string, unknown>) {
    const dto = plainToInstance(CreateContactDto, payload);

    return validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
  }

  it('should accept a valid commercial request', async () => {
    const errors = await validateDto(validCommercialRequest);

    expect(errors).toHaveLength(0);
  });

  it('should accept a valid non-commercial request', async () => {
    const errors = await validateDto(validNonCommercialRequest);

    expect(errors).toHaveLength(0);
  });

  it('should reject a commercial category for a non-commercial request', async () => {
    const errors = await validateDto({
      ...validNonCommercialRequest,
      category: CommercialContactCategory.PRICING,
    });

    expect(errors.some((error) => error.property === 'category')).toBe(true);
  });

  it('should reject a non-commercial category for a commercial request', async () => {
    const errors = await validateDto({
      ...validCommercialRequest,
      category: NonCommercialContactCategory.FEEDBACK,
    });

    expect(errors.some((error) => error.property === 'category')).toBe(true);
  });

  it('should require company details for commercial requests', async () => {
    const request = {
      ...validCommercialRequest,
      companyName: undefined,
      companySize: undefined,
      desiredNextStep: undefined,
    };

    const errors = await validateDto(request);

    expect(
      errors.some((error) =>
        ['companyName', 'companySize', 'desiredNextStep'].includes(
          error.property,
        ),
      ),
    ).toBe(true);
  });

  it('should reject invalid email addresses', async () => {
    const errors = await validateDto({
      ...validNonCommercialRequest,
      email: 'invalid-email',
    });

    expect(errors.some((error) => error.property === 'email')).toBe(true);
  });

  it('should reject messages that are too short', async () => {
    const errors = await validateDto({
      ...validNonCommercialRequest,
      message: 'Short',
    });

    expect(errors.some((error) => error.property === 'message')).toBe(true);
  });

  it('should reject invalid commercial company sizes', async () => {
    const errors = await validateDto({
      ...validCommercialRequest,
      companySize: 'INVALID',
    });

    expect(errors.some((error) => error.property === 'companySize')).toBe(true);
  });

  it('should reject a client-supplied application name', async () => {
    const errors = await validateDto({
      ...validNonCommercialRequest,
      applicationName: 'Another Application',
    });

    expect(errors.some((error) => error.property === 'applicationName')).toBe(
      true,
    );
  });
});
