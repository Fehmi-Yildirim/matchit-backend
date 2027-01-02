import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { EmploymentType } from '../../../../generated/prisma/enums';
import { CreateWorkExperienceTranslationDto } from './create-work-experience-translation.dto';

export class CreateWorkExperienceDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(2)
  @ArrayUnique(
    (translation: CreateWorkExperienceTranslationDto) => translation.locale,
  )
  @ValidateNested({ each: true })
  @Type(() => CreateWorkExperienceTranslationDto)
  translations: CreateWorkExperienceTranslationDto[];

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
}
