import { CvTemplateId } from './dto/generate-cv.dto';

export interface CvTemplate {
  id: CvTemplateId;
  name: string;
  accentColor: string;
  fontSize: number;
  headerAlignment: 'left' | 'center';
  headerFontSize: number;
  sectionHeadingStyle: 'uppercase' | 'title-case';
  showSectionDivider: boolean;
}

export const CV_TEMPLATES: CvTemplate[] = [
  {
    id: 'modern',
    name: 'Modern',
    accentColor: '#2563eb',
    fontSize: 10,
    headerAlignment: 'left',
    headerFontSize: 26,
    sectionHeadingStyle: 'uppercase',
    showSectionDivider: true,
  },
  {
    id: 'professional',
    name: 'Professional',
    accentColor: '#334155',
    fontSize: 10,
    headerAlignment: 'left',
    headerFontSize: 22,
    sectionHeadingStyle: 'title-case',
    showSectionDivider: true,
  },
  {
    id: 'minimal',
    name: 'Minimal',
    accentColor: '#111827',
    fontSize: 9,
    headerAlignment: 'left',
    headerFontSize: 20,
    sectionHeadingStyle: 'title-case',
    showSectionDivider: false,
  },
];

export function getCvTemplate(id: CvTemplateId): CvTemplate {
  return CV_TEMPLATES.find((template) => template.id === id) ?? CV_TEMPLATES[0];
}
