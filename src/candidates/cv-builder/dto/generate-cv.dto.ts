import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export const CV_TEMPLATES = [
  'modern',
  'executive',
  'minimal',
  'creative',
  'professional',
  'elegant',
] as const;

export type CvTemplateId = (typeof CV_TEMPLATES)[number];

export const CV_SECTIONS = [
  'summary',
  'experience',
  'education',
  'skills',
  'certifications',
  'languages',
] as const;

export type CvSectionId = (typeof CV_SECTIONS)[number];

export class CvExperienceOverrideDto {
  @IsOptional()
  @IsString()
  jobTitle?: string;

  @IsOptional()
  @IsString()
  companyName?: string;

  @IsOptional()
  @IsString()
  employmentType?: string;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;

  @IsOptional()
  @IsBoolean()
  isCurrent?: boolean;

  @IsOptional()
  @IsString()
  description?: string;
}

export class CvEducationOverrideDto {
  @IsOptional()
  @IsString()
  institutionName?: string;

  @IsOptional()
  @IsString()
  degree?: string;

  @IsOptional()
  @IsString()
  fieldOfStudy?: string;

  @IsOptional()
  @IsString()
  startDate?: string;

  @IsOptional()
  @IsString()
  endDate?: string;

  @IsOptional()
  @IsString()
  description?: string;
}

export class CvSkillOverrideDto {
  @IsString()
  name!: string;
}

export class CvCertificationOverrideDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  issuingOrganization?: string;

  @IsOptional()
  @IsString()
  issueDate?: string;

  @IsOptional()
  @IsString()
  expirationDate?: string;

  @IsOptional()
  @IsString()
  credentialId?: string;

  @IsOptional()
  @IsString()
  credentialUrl?: string;
}

export class CvLanguageOverrideDto {
  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsString()
  proficiency?: string;
}

export class CvContentOverridesDto {
  @IsOptional()
  @IsString()
  headline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  summaryTitle?: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CvExperienceOverrideDto)
  experience?: CvExperienceOverrideDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CvEducationOverrideDto)
  education?: CvEducationOverrideDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CvSkillOverrideDto)
  skills?: CvSkillOverrideDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CvCertificationOverrideDto)
  certifications?: CvCertificationOverrideDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CvLanguageOverrideDto)
  languages?: CvLanguageOverrideDto[];
}

export class GenerateCvDto {
  @IsOptional()
  @IsIn(CV_TEMPLATES)
  template: CvTemplateId = 'modern';

  // The order of sections determines their order in the PDF.
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(CV_SECTIONS, { each: true })
  sections?: CvSectionId[];

  @IsOptional()
  @IsBoolean()
  includePhoto = false;

  @IsOptional()
  @IsBoolean()
  includeEmploymentType = true;

  @IsOptional()
  @ValidateNested()
  @Type(() => CvContentOverridesDto)
  content?: CvContentOverridesDto;
}
