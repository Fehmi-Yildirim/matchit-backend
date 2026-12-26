import { CvTemplateId } from './dto/generate-cv.dto';

export interface CvTemplate {
  id: CvTemplateId;
  name: string;
  accentColor: string;
  fontSize: number;
  fontFamily: 'Helvetica' | 'Times-Roman';
  layout: 'single-column' | 'two-column';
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
    fontFamily: 'Helvetica',
    layout: 'single-column',
    headerAlignment: 'left',
    headerFontSize: 26,
    sectionHeadingStyle: 'uppercase',
    showSectionDivider: true,
  },
  {
    id: 'executive',
    name: 'Executive',
    accentColor: '#1e293b',
    fontSize: 10,
    fontFamily: 'Times-Roman',
    layout: 'single-column',
    headerAlignment: 'left',
    headerFontSize: 28,
    sectionHeadingStyle: 'uppercase',
    showSectionDivider: true,
  },
  {
    id: 'minimal',
    name: 'Minimal',
    accentColor: '#111827',
    fontSize: 9,
    fontFamily: 'Helvetica',
    layout: 'single-column',
    headerAlignment: 'left',
    headerFontSize: 20,
    sectionHeadingStyle: 'title-case',
    showSectionDivider: false,
  },
  {
    id: 'creative',
    name: 'Creative',
    accentColor: '#7c3aed',
    fontSize: 10,
    fontFamily: 'Helvetica',
    layout: 'two-column',
    headerAlignment: 'left',
    headerFontSize: 28,
    sectionHeadingStyle: 'uppercase',
    showSectionDivider: false,
  },
  {
    id: 'professional',
    name: 'Professional',
    accentColor: '#334155',
    fontSize: 10,
    fontFamily: 'Helvetica',
    layout: 'two-column',
    headerAlignment: 'left',
    headerFontSize: 22,
    sectionHeadingStyle: 'title-case',
    showSectionDivider: true,
  },
  {
    id: 'elegant',
    name: 'Elegant',
    accentColor: '#9a7653',
    fontSize: 10,
    fontFamily: 'Times-Roman',
    layout: 'single-column',
    headerAlignment: 'center',
    headerFontSize: 27,
    sectionHeadingStyle: 'title-case',
    showSectionDivider: true,
  },
];

export function getCvTemplate(id: CvTemplateId): CvTemplate {
  return CV_TEMPLATES.find((template) => template.id === id) ?? CV_TEMPLATES[0];
}
