import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
  Validate,
  ValidateIf,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  ValidationArguments,
} from 'class-validator';

export enum ContactRequestType {
  COMMERCIAL = 'COMMERCIAL',
  NON_COMMERCIAL = 'NON_COMMERCIAL',
}

export enum CommercialContactCategory {
  PRODUCT_DEMO = 'PRODUCT_DEMO',
  EXTENDED_TRIAL = 'EXTENDED_TRIAL',
  PRICING = 'PRICING',
  PURCHASE = 'PURCHASE',
  PARTNERSHIP = 'PARTNERSHIP',
}

export enum NonCommercialContactCategory {
  TECHNICAL_SUPPORT = 'TECHNICAL_SUPPORT',
  ACCOUNT_ISSUE = 'ACCOUNT_ISSUE',
  FEEDBACK = 'FEEDBACK',
  GENERAL = 'GENERAL',
  PRIVACY = 'PRIVACY',
}

export enum CompanySize {
  ONE_TO_TEN = '1-10',
  ELEVEN_TO_FIFTY = '11-50',
  FIFTY_ONE_TO_TWO_HUNDRED = '51-200',
  TWO_HUNDRED_PLUS = '200+',
}

export enum DesiredNextStep {
  DEMO = 'DEMO',
  TRIAL = 'TRIAL',
  PRICING_PROPOSAL = 'PRICING_PROPOSAL',
  CONTACT = 'CONTACT',
}

@ValidatorConstraint({
  name: 'isCategoryForRequestType',
  async: false,
})
class IsCategoryForRequestTypeConstraint implements ValidatorConstraintInterface {
  validate(category: string, args: ValidationArguments): boolean {
    const dto = args.object as CreateContactDto;

    if (dto.requestType === ContactRequestType.COMMERCIAL) {
      return Object.values(CommercialContactCategory).includes(
        category as CommercialContactCategory,
      );
    }

    if (dto.requestType === ContactRequestType.NON_COMMERCIAL) {
      return Object.values(NonCommercialContactCategory).includes(
        category as NonCommercialContactCategory,
      );
    }

    return false;
  }

  defaultMessage(): string {
    return 'Category must match the selected request type.';
  }
}

export class CreateContactDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  applicationName: string;

  @IsEnum(ContactRequestType)
  requestType: ContactRequestType;

  @IsEnum({
    ...CommercialContactCategory,
    ...NonCommercialContactCategory,
  })
  @Validate(IsCategoryForRequestTypeConstraint)
  category: CommercialContactCategory | NonCommercialContactCategory;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsEmail()
  @MaxLength(254)
  email: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(3)
  @MaxLength(150)
  subject: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(10)
  @MaxLength(5000)
  message: string;

  @ValidateIf(
    (dto: CreateContactDto) =>
      dto.requestType === ContactRequestType.COMMERCIAL,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  companyName?: string;

  @ValidateIf(
    (dto: CreateContactDto) =>
      dto.requestType === ContactRequestType.COMMERCIAL,
  )
  @IsEnum(CompanySize)
  companySize?: CompanySize;

  @ValidateIf(
    (dto: CreateContactDto) =>
      dto.requestType === ContactRequestType.COMMERCIAL,
  )
  @IsEnum(DesiredNextStep)
  desiredNextStep?: DesiredNextStep;
}
