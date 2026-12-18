import { CvTemplateId } from './dto/generate-cv.dto';

export interface CvTemplate {
  id: CvTemplateId;
  name: string;
  accentColor: string;
  fontSize: number;
}

export const CV_TEMPLATES: CvTemplate[] = [
  {
    id: 'modern',
    name: 'Modern',
    accentColor: '#2563eb',
    fontSize: 10,
  },
  {
    id: 'professional',
    name: 'Professional',
    accentColor: '#334155',
    fontSize: 10,
  },
  {
    id: 'minimal',
    name: 'Minimal',
    accentColor: '#111827',
    fontSize: 9,
  },
];

export function getCvTemplate(id: CvTemplateId): CvTemplate {
  return CV_TEMPLATES.find((template) => template.id === id) ?? CV_TEMPLATES[0];
}
