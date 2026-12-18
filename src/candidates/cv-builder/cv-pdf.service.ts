import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { CvBuilderService } from './cv-builder.service';
import { GenerateCvDto, CvSectionId } from './dto/generate-cv.dto';
import { getCvTemplate } from './cv-template.registry';

type CvProfile = Awaited<ReturnType<CvBuilderService['getProfile']>>;

const DEFAULT_SECTIONS: CvSectionId[] = [
  'summary',
  'experience',
  'education',
  'skills',
  'certifications',
  'languages',
];

@Injectable()
export class CvPdfService {
  async generate(profile: CvProfile, options: GenerateCvDto): Promise<Buffer> {
    const template = getCvTemplate(options.template ?? 'modern');
    const sections = options.sections ?? DEFAULT_SECTIONS;
    const content = options.content;

    const headline =
      content?.headline !== undefined ? content.headline : profile.headline;

    const summaryTitle = content?.summaryTitle ?? 'Professional summary';
    const summary =
      content?.summary !== undefined ? content.summary : profile.summary;

    const experiences = content?.experience ?? profile.workExperiences;
    const educations = content?.education ?? profile.educations;
    const skills = content?.skills;
    const certifications = content?.certifications ?? profile.certifications;
    const languages = content?.languages ?? profile.languages;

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
        .fontSize(template.headerFontSize)
        .fillColor(template.accentColor)
        .text(heading, {
          align: template.headerAlignment,
        });

      if (headline) {
        doc
          .moveDown(0.3)
          .font('Helvetica')
          .fontSize(12)
          .fillColor('#444444')
          .text(headline, {
            align: template.headerAlignment,
          });
      }

      const contact = [
        profile.personalInfo.email,
        profile.personalInfo.location,
      ]
        .filter(Boolean)
        .join(' | ');

      if (contact) {
        doc.moveDown(0.5).fontSize(9).fillColor('#666666').text(contact, {
          align: template.headerAlignment,
        });
      }

      const addHeading = (title: string) => {
        const headingText =
          template.sectionHeadingStyle === 'uppercase'
            ? title.toUpperCase()
            : title;

        doc.moveDown(1);

        doc
          .font('Helvetica-Bold')
          .fontSize(14)
          .fillColor(template.accentColor)
          .text(headingText);

        if (template.showSectionDivider) {
          const y = doc.y + 4;

          doc
            .moveTo(doc.page.margins.left, y)
            .lineTo(doc.page.width - doc.page.margins.right, y)
            .strokeColor(template.accentColor)
            .lineWidth(0.7)
            .stroke();

          doc.moveDown(0.5);
        } else {
          doc.moveDown(0.4);
        }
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

      const formatEmploymentType = (value?: string | null) => {
        if (!value) return '';

        const labels: Record<string, string> = {
          FULL_TIME: 'Full-time',
          PART_TIME: 'Part-time',
          CONTRACT: 'Contract',
          FREELANCE: 'Freelance',
          INTERNSHIP: 'Internship',
        };

        return labels[value] ?? value.replaceAll('_', ' ');
      };

      const renderSection = (section: CvSectionId) => {
        switch (section) {
          case 'summary': {
            if (!summary) return;

            addHeading(summaryTitle);
            addText(summary);
            break;
          }
          case 'experience': {
            if (!experiences.length) return;

            addHeading('Work experience');

            for (const item of experiences) {
              const experienceHeading = [item.jobTitle, item.companyName]
                .filter(Boolean)
                .join(' - ');

              if (experienceHeading) {
                doc
                  .font('Helvetica-Bold')
                  .fontSize(11)
                  .fillColor('#222222')
                  .text(experienceHeading);
              }

              addText(formatEmploymentType(item.employmentType));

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
            break;
          }

          case 'education': {
            if (!educations.length) return;

            addHeading('Education');

            for (const item of educations) {
              doc
                .font('Helvetica-Bold')
                .fontSize(11)
                .fillColor('#222222')
                .text(item.institutionName ?? '');

              addText(
                [item.degree, item.fieldOfStudy].filter(Boolean).join(' - '),
              );

              addText(
                [formatDate(item.startDate), formatDate(item.endDate)]
                  .filter(Boolean)
                  .join(' - '),
              );

              addText(item.description);
              doc.moveDown(0.5);
            }
            break;
          }

          case 'skills': {
            const skillNames = skills
              ? skills.map((item) => item.name)
              : profile.skills.map((item) => item.skill.name);

            const visibleSkills = skillNames.filter(Boolean);

            if (!visibleSkills.length) return;

            addHeading('Skills');
            addText(visibleSkills.join(' • '));
            break;
          }

          case 'certifications': {
            if (!certifications.length) return;

            addHeading('Certifications');

            for (const item of certifications) {
              doc
                .font('Helvetica-Bold')
                .fontSize(11)
                .fillColor('#222222')
                .text(item.name ?? '');

              addText(item.issuingOrganization);

              addText(
                item.issueDate ? `Issued: ${formatDate(item.issueDate)}` : null,
              );

              addText(
                item.expirationDate
                  ? `Expires: ${formatDate(item.expirationDate)}`
                  : null,
              );

              addText(
                item.credentialId
                  ? `Credential ID: ${item.credentialId}`
                  : null,
              );

              addText(
                item.credentialUrl
                  ? `Credential URL: ${item.credentialUrl}`
                  : null,
              );

              doc.moveDown(0.4);
            }
            break;
          }

          case 'languages': {
            if (!languages.length) return;

            const languageLabels = languages.map((item) => {
              if (!item.proficiency) return item.language;
              return `${item.language} (${item.proficiency})`;
            });

            addHeading('Languages');
            addText(languageLabels.filter(Boolean).join(' • '));
            break;
          }
        }
      };

      // The order of options.sections determines the order of sections in the PDF.
      for (const section of sections) {
        renderSection(section);
      }

      doc.end();
    });
  }
}
