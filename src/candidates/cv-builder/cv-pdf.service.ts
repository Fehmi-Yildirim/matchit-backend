import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { CvBuilderService } from './cv-builder.service';
import { GenerateCvDto, CvSectionId } from './dto/generate-cv.dto';
import { getCvTemplate } from './cv-template.registry';

type CvProfile = Awaited<ReturnType<CvBuilderService['getProfile']>>;

@Injectable()
export class CvPdfService {
  async generate(profile: CvProfile, options: GenerateCvDto): Promise<Buffer> {
    const template = getCvTemplate(options.template ?? 'modern');

    const sections: CvSectionId[] = options.sections ?? [
      'summary',
      'experience',
      'education',
      'skills',
      'certifications',
      'languages',
    ];

    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 50, bottom: 50, left: 50, right: 50 },
      info: {
        Title: `CV - ${profile.personalInfo.firstName} ${profile.personalInfo.lastName}`,
        Author: `${profile.personalInfo.firstName} ${profile.personalInfo.lastName}`,
      },
    });

    const chunks: Buffer[] = [];

    return new Promise((resolve, reject) => {
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const heading = `${profile.personalInfo.firstName} ${profile.personalInfo.lastName}`;

      doc
        .font('Helvetica-Bold')
        .fontSize(24)
        .fillColor(template.accentColor)
        .text(heading);

      if (profile.headline) {
        doc.moveDown(0.3);
        doc
          .font('Helvetica')
          .fontSize(12)
          .fillColor('#444444')
          .text(profile.headline);
      }

      const contact = [
        profile.personalInfo.email,
        profile.personalInfo.location,
      ]
        .filter(Boolean)
        .join(' | ');

      if (contact) {
        doc.moveDown(0.5);
        doc.fontSize(9).fillColor('#666666').text(contact);
      }

      const addHeading = (title: string) => {
        doc.moveDown(1);
        doc
          .font('Helvetica-Bold')
          .fontSize(14)
          .fillColor(template.accentColor)
          .text(title);
        doc.moveDown(0.4);
      };

      const addText = (value?: string | null) => {
        if (value) {
          doc
            .font('Helvetica')
            .fontSize(template.fontSize)
            .fillColor('#222222')
            .text(value, { lineGap: 2 });
        }
      };

      const formatDate = (value?: Date | string | null) => {
        if (!value) return '';
        return new Date(value).toLocaleDateString('en-GB', {
          month: 'short',
          year: 'numeric',
        });
      };

      if (sections.includes('summary') && profile.summary) {
        addHeading('Professional summary');
        addText(profile.summary);
      }

      if (sections.includes('experience') && profile.workExperiences.length) {
        addHeading('Work experience');

        for (const item of profile.workExperiences) {
          doc
            .font('Helvetica-Bold')
            .fontSize(11)
            .fillColor('#222222')
            .text(`${item.jobTitle} - ${item.companyName}`);

          const period = [
            formatDate(item.startDate),
            item.isCurrent ? 'Present' : formatDate(item.endDate),
          ]
            .filter(Boolean)
            .join(' - ');

          addText(period);
          addText(item.description);
          doc.moveDown(0.5);
        }
      }

      if (sections.includes('education') && profile.educations.length) {
        addHeading('Education');

        for (const item of profile.educations) {
          doc
            .font('Helvetica-Bold')
            .fontSize(11)
            .fillColor('#222222')
            .text(item.institutionName);

          addText([item.degree, item.fieldOfStudy].filter(Boolean).join(' - '));
          addText(
            [formatDate(item.startDate), formatDate(item.endDate)]
              .filter(Boolean)
              .join(' - '),
          );
          addText(item.description);
          doc.moveDown(0.5);
        }
      }

      if (sections.includes('skills') && profile.skills.length) {
        addHeading('Skills');
        addText(
          profile.skills
            .map((item) => item.skill.name)
            .filter(Boolean)
            .join(' • '),
        );
      }

      if (
        sections.includes('certifications') &&
        profile.certifications.length
      ) {
        addHeading('Certifications');

        for (const item of profile.certifications) {
          doc
            .font('Helvetica-Bold')
            .fontSize(11)
            .fillColor('#222222')
            .text(item.name);

          addText(item.issuingOrganization);
          addText(formatDate(item.issueDate));
          doc.moveDown(0.4);
        }
      }

      if (sections.includes('languages') && profile.languages.length) {
        addHeading('Languages');
        addText(
          profile.languages
            .map((item) => `${item.language} (${item.proficiency})`)
            .join(' • '),
        );
      }

      doc.end();
    });
  }
}
