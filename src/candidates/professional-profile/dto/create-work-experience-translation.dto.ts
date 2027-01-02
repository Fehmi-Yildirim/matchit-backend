import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateWorkExperienceTranslationDto {
  @IsIn(['nl', 'en'])
  locale: string;

  @IsString()
  @MaxLength(150)
  jobTitle: string;

  @IsString()
  @MaxLength(150)
  companyName: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}
