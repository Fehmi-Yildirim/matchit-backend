import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateCourseTranslationDto {
  @IsIn(['nl', 'en'])
  locale: string;

  @IsString()
  @MaxLength(150)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  institution?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}
