import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { LanguageProficiency } from '../../../../generated/prisma/enums';

export class UpdateLanguageDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  language?: string;

  @IsOptional()
  @IsEnum(LanguageProficiency)
  proficiency?: LanguageProficiency;
}
