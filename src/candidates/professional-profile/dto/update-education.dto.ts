import { IsDateString, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateEducationDto {
  @IsOptional()
  @IsString()
  @MaxLength(150)
  institutionName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  degree?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  fieldOfStudy?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}
