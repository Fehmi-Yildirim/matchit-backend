import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  Max,
} from 'class-validator';

import {
  CandidateGender,
  EmploymentSituation,
  WorkingHoursType,
} from '../../../generated/prisma/client';

export class CreateCandidateDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  headline?: string;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  location?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryMin?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  salaryMax?: number;

  @IsOptional()
  @IsString()
  @MaxLength(3)
  currency?: string;

  @IsOptional()
  @IsDateString()
  availabilityDate?: string;

  @IsOptional()
  @IsString()
  remotePreference?: string;

  // Personal information

  @IsOptional()
  @IsString()
  @MaxLength(30)
  phoneNumber?: string;

  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @IsOptional()
  @IsEnum(CandidateGender)
  gender?: CandidateGender;

  // Employment preferences

  @IsOptional()
  @IsEnum(EmploymentSituation)
  employmentSituation?: EmploymentSituation;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(168)
  minimumHoursPerWeek?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(168)
  maximumHoursPerWeek?: number;

  @IsOptional()
  @IsEnum(WorkingHoursType)
  workingHoursType?: WorkingHoursType;

  @IsOptional()
  @IsBoolean()
  availableForWork?: boolean;

  // Additional information

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @MaxLength(10, { each: true })
  drivingLicenseCategories?: string[];
}
