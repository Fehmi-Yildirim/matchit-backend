import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { EmploymentType } from '../../../../generated/prisma/enums';

export class CreateWorkExperienceDto {
  @IsString()
  @MaxLength(150)
  jobTitle: string;

  @IsString()
  @MaxLength(150)
  companyName: string;

  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @IsDateString()
  startDate: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsBoolean()
  isCurrent?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}
