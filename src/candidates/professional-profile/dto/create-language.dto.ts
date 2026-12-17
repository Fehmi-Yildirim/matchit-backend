import { IsEnum, IsString, MaxLength, MinLength } from 'class-validator';
import { LanguageProficiency } from '../../../../generated/prisma/enums';

export class CreateLanguageDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  language: string;

  @IsEnum(LanguageProficiency)
  proficiency: LanguageProficiency;
}
