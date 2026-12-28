import { CvTemplateId } from './dto/generate-cv.dto';

export interface CvLayoutConfig {
  page: {
    width: number;
    height: number;
    marginTop: number;
    marginRight: number;
    marginBottom: number;
    marginLeft: number;
  };
  columns: {
    sidebarWidth: number;
    gap: number;
  };
  photo: {
    size: number;
    borderWidth: number;
    borderColor: string;
    sidebarTop: number;
    sidebarOffsetX: number;
    sidebarGap: number;
  };
  typography: {
    sectionHeadingSize: number;
    itemHeadingSize: number;
    metadataSize: number;
    sidebarHeadingSize: number;
    sidebarBodySize: number;
    sidebarEmailSize: number;
    lineGap: number;
  };
  spacing: {
    sectionBefore: number;
    sectionAfterDivider: number;
    sectionAfterHeading: number;
    itemDescriptionBefore: number;
    experienceItemAfter: number;
    educationItemAfter: number;
    certificationItemAfter: number;
  };
  contact: {
    iconSize: number;
    iconGap: number;
  };
}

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
  layoutConfig: CvLayoutConfig;
}

export const DEFAULT_CV_LAYOUT: CvLayoutConfig = {
  page: {
    width: 595.28,
    height: 841.89,
    marginTop: 45,
    marginRight: 45,
    marginBottom: 45,
    marginLeft: 45,
  },
  columns: {
    sidebarWidth: 135,
    gap: 22,
  },
  photo: {
    size: 75,
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    sidebarTop: 55,
    sidebarOffsetX: 18,
    sidebarGap: 18,
  },
  typography: {
    sectionHeadingSize: 13,
    itemHeadingSize: 11,
    metadataSize: 9,
    sidebarHeadingSize: 10,
    sidebarBodySize: 8.5,
    sidebarEmailSize: 7,
    lineGap: 2,
  },
  spacing: {
    sectionBefore: 0.9,
    sectionAfterDivider: 0.6,
    sectionAfterHeading: 0.4,
    itemDescriptionBefore: 4,
    experienceItemAfter: 7,
    educationItemAfter: 0.5,
    certificationItemAfter: 0.4,
  },
  contact: {
    iconSize: 12,
    iconGap: 6,
  },
};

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
    layoutConfig: DEFAULT_CV_LAYOUT,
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
    layoutConfig: DEFAULT_CV_LAYOUT,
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
    layoutConfig: DEFAULT_CV_LAYOUT,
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
    layoutConfig: DEFAULT_CV_LAYOUT,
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
    layoutConfig: DEFAULT_CV_LAYOUT,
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
    layoutConfig: DEFAULT_CV_LAYOUT,
  },
];

export function getCvTemplate(id: CvTemplateId): CvTemplate {
  return CV_TEMPLATES.find((template) => template.id === id) ?? CV_TEMPLATES[0];
}
