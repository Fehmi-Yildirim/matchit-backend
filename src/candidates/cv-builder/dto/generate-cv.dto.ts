import { ArrayUnique, IsArray, IsIn, IsOptional } from 'class-validator';

export const CV_TEMPLATES = ['modern', 'professional', 'minimal'] as const;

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

export class GenerateCvDto {
  @IsOptional()
  @IsIn(CV_TEMPLATES)
  template: CvTemplateId = 'modern';

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(CV_SECTIONS, { each: true })
  sections?: CvSectionId[];
}
