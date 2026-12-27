import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { CvBuilderService } from './cv-builder.service';
import { GenerateCvDto, CvSectionId } from './dto/generate-cv.dto';
import { getCvTemplate } from './cv-template.registry';

type CvProfile = Awaited<ReturnType<CvBuilderService['getProfile']>>;
type ContactIconType = 'email' | 'location';

const DEFAULT_SECTIONS: CvSectionId[] = [
  'summary',
  'experience',
  'education',
  'skills',
  'certifications',
  'languages',
];

const PAGE_MARGIN = 45;
const SIDEBAR_WIDTH = 135;
const COLUMN_GAP = 22;
const BODY_COLOR = '#222222';
const MUTED_COLOR = '#666666';
const PHOTO_SIZE = 75;
const PHOTO_BORDER_COLOR = '#e5e7eb';
const PHOTO_BORDER_WIDTH = 1.5;
const CONTACT_ICON_SIZE = 12;
const CONTACT_ICON_GAP = 6;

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

    const firstName = profile.personalInfo.firstName;
    const lastName = profile.personalInfo.lastName;
    const fullName = `${firstName} ${lastName}`;

    const isTwoColumn = template.layout === 'two-column';
    const isProfessional = template.id === 'professional';
    const bodyFont = template.fontFamily;
    const boldFont =
      template.fontFamily === 'Times-Roman' ? 'Times-Bold' : 'Helvetica-Bold';

    const pageWidth = 595.28;
    const mainX = isTwoColumn
      ? PAGE_MARGIN + SIDEBAR_WIDTH + COLUMN_GAP
      : PAGE_MARGIN;

    const mainWidth = isTwoColumn
      ? pageWidth - mainX - PAGE_MARGIN
      : pageWidth - PAGE_MARGIN * 2;

    const photoBuffer = options.includePhoto
      ? await this.loadProfilePhoto(profile.photoPath)
      : null;

    const doc = new PDFDocument({
      size: 'A4',
      margins: {
        top: 45,
        bottom: 45,
        left: mainX,
        right: PAGE_MARGIN,
      },
      info: {
        Title: `CV - ${fullName}`,
        Author: fullName,
      },
    });

    const chunks: Buffer[] = [];

    return new Promise((resolve, reject) => {
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const addText = (
        value?: string | null,
        options: {
          font?: string;
          size?: number;
          color?: string;
          lineGap?: number;
        } = {},
      ) => {
        if (!value) return;

        doc
          .font(options.font ?? bodyFont)
          .fontSize(options.size ?? template.fontSize)
          .fillColor(options.color ?? BODY_COLOR)
          .text(value, {
            width: mainWidth,
            lineGap: options.lineGap ?? 2,
          });
      };

      const addHeading = (title: string) => {
        const headingText =
          template.sectionHeadingStyle === 'uppercase'
            ? title.toUpperCase()
            : title;

        doc.moveDown(0.9);

        doc
          .font(boldFont)
          .fontSize(13)
          .fillColor(template.accentColor)
          .text(headingText, { width: mainWidth });

        if (template.showSectionDivider) {
          const y = doc.y + 4;

          doc
            .moveTo(mainX, y)
            .lineTo(mainX + mainWidth, y)
            .strokeColor(template.accentColor)
            .lineWidth(0.7)
            .stroke();

          doc.moveDown(0.6);
        } else {
          doc.moveDown(0.4);
        }
      };

      const addItemHeading = (value: string) => {
        if (!value) return;

        doc
          .font(boldFont)
          .fontSize(11)
          .fillColor(BODY_COLOR)
          .text(value, { width: mainWidth });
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

      const getContactDetails = () =>
        [
          {
            type: 'email' as const,
            value: profile.personalInfo.email,
          },
          {
            type: 'location' as const,
            value: profile.personalInfo.location,
          },
        ].filter((item) => Boolean(item.value));

      const getSkillNames = () => {
        const skillNames = skills
          ? skills.map((item) => item.name)
          : profile.skills.map((item) => item.skill.name);

        return skillNames.filter(Boolean);
      };

      const renderContactIcon = (
        type: ContactIconType,
        x: number,
        y: number,
        size = CONTACT_ICON_SIZE,
      ) => {
        const centerY = y + size / 2;

        doc.save();
        doc
          .lineWidth(1)
          .strokeColor(template.accentColor)
          .lineCap('round')
          .lineJoin('round');

        if (type === 'email') {
          const envelopeHeight = size * 0.68;
          const envelopeY = y + (size - envelopeHeight) / 2;
          const envelopeWidth = size;

          doc
            .moveTo(x, envelopeY)
            .lineTo(x + envelopeWidth, envelopeY)
            .lineTo(x + envelopeWidth, envelopeY + envelopeHeight)
            .lineTo(x, envelopeY + envelopeHeight)
            .closePath()
            .stroke();

          doc
            .moveTo(x + 0.5, envelopeY + 1)
            .lineTo(x + envelopeWidth / 2, envelopeY + envelopeHeight * 0.58)
            .lineTo(x + envelopeWidth - 0.5, envelopeY + 1)
            .stroke();
        } else {
          const centerX = x + size / 2;
          const radius = size * 0.34;
          const bottomY = y + size;

          doc
            .moveTo(centerX, bottomY)
            .bezierCurveTo(
              x + size * 0.78,
              y + size * 0.72,
              x + size,
              y + size * 0.42,
              x + size * 0.78,
              y + size * 0.18,
            )
            .bezierCurveTo(
              x + size * 0.55,
              y - size * 0.05,
              x + size * 0.15,
              y + size * 0.05,
              x + size * 0.08,
              y + size * 0.38,
            )
            .bezierCurveTo(
              x + size * 0.02,
              y + size * 0.62,
              x + size * 0.25,
              y + size * 0.83,
              centerX,
              bottomY,
            )
            .stroke();

          doc.circle(centerX, centerY - size * 0.08, radius * 0.38).stroke();
        }

        doc.restore();
      };

      const renderInlineItem = (heading: string, details: string[]) => {
        const visibleDetails = details.filter(Boolean);
        const detailsText = visibleDetails.join(' | ');

        if (heading) {
          doc
            .font(boldFont)
            .fontSize(11)
            .fillColor(BODY_COLOR)
            .text(heading, {
              width: mainWidth,
              continued: Boolean(detailsText),
            });
        }

        if (detailsText) {
          doc
            .font(bodyFont)
            .fontSize(9)
            .fillColor(MUTED_COLOR)
            .text(`${heading ? ' | ' : ''}${detailsText}`, {
              width: mainWidth,
            });
        }
      };

      const renderProfilePhoto = (x: number, y: number) => {
        if (!photoBuffer) return;

        const centerX = x + PHOTO_SIZE / 2;
        const centerY = y + PHOTO_SIZE / 2;
        const radius = PHOTO_SIZE / 2;

        doc.save();
        doc.circle(centerX, centerY, radius).clip();
        doc.image(photoBuffer, x, y, {
          cover: [PHOTO_SIZE, PHOTO_SIZE],
          align: 'center',
          valign: 'center',
        });
        doc.restore();

        doc.save();
        doc
          .circle(centerX, centerY, radius - PHOTO_BORDER_WIDTH / 2)
          .lineWidth(PHOTO_BORDER_WIDTH)
          .strokeColor(PHOTO_BORDER_COLOR)
          .stroke();
        doc.restore();
      };

      const renderHeader = () => {
        const headerWidth = photoBuffer
          ? mainWidth - PHOTO_SIZE - 16
          : mainWidth;

        doc
          .font(boldFont)
          .fontSize(template.headerFontSize)
          .fillColor(template.accentColor)
          .text(fullName, {
            width: headerWidth,
            align: template.headerAlignment,
          });

        if (headline) {
          doc
            .moveDown(0.3)
            .font(bodyFont)
            .fontSize(12)
            .fillColor('#444444')
            .text(headline, {
              width: headerWidth,
              align: template.headerAlignment,
            });
        }

        if (!isTwoColumn) {
          const contactDetails = getContactDetails();

          if (contactDetails.length) {
            doc.moveDown(0.5);

            for (const detail of contactDetails) {
              doc.font(bodyFont).fontSize(9).fillColor(MUTED_COLOR);

              const contactY = doc.y;
              const textWidth = doc.widthOfString(detail.value);
              const rowWidth = Math.min(
                textWidth + CONTACT_ICON_SIZE + CONTACT_ICON_GAP,
                headerWidth,
              );

              const rowX =
                template.headerAlignment === 'center'
                  ? mainX + (headerWidth - rowWidth) / 2
                  : mainX;

              renderContactIcon(detail.type, rowX, contactY + 1);

              doc
                .font(bodyFont)
                .fontSize(9)
                .fillColor(MUTED_COLOR)
                .text(
                  detail.value,
                  rowX + CONTACT_ICON_SIZE + CONTACT_ICON_GAP,
                  contactY,
                  {
                    width: headerWidth - CONTACT_ICON_SIZE - CONTACT_ICON_GAP,
                    lineGap: 1,
                  },
                );

              doc.y += 3;
            }
          }
        }

        doc.moveDown(0.5);
      };

      const renderSidebar = () => {
        if (!isTwoColumn) return;

        const sidebarX = PAGE_MARGIN;
        const sidebarTextWidth = SIDEBAR_WIDTH - 18;
        const sidebarColor = template.id === 'creative' ? '#f3edff' : '#f1f5f9';

        doc
          .save()
          .rect(0, 0, SIDEBAR_WIDTH + PAGE_MARGIN + 5, doc.page.height)
          .fill(sidebarColor)
          .restore();

        let sidebarY = 55;

        if (photoBuffer) {
          const photoX = (SIDEBAR_WIDTH - PHOTO_SIZE) / 2 + 18;
          renderProfilePhoto(photoX, sidebarY);
          sidebarY += PHOTO_SIZE + 18;
        }

        const addSidebarHeading = (title: string) => {
          doc
            .font(boldFont)
            .fontSize(10)
            .fillColor(template.accentColor)
            .text(title.toUpperCase(), sidebarX + 9, sidebarY, {
              width: sidebarTextWidth,
            });

          sidebarY = doc.y + 7;
        };

        const addSidebarText = (value?: string | null) => {
          if (!value) return;

          doc
            .font(bodyFont)
            .fontSize(8.5)
            .fillColor(BODY_COLOR)
            .text(value, sidebarX + 9, sidebarY, {
              width: sidebarTextWidth,
              lineGap: 2,
            });

          sidebarY = doc.y + 6;
        };

        const addSidebarContact = (
          type: ContactIconType,
          value?: string | null,
        ) => {
          if (!value) return;

          const iconX = sidebarX + 9;
          const textX = iconX + CONTACT_ICON_SIZE + CONTACT_ICON_GAP;
          const textWidth =
            sidebarTextWidth - CONTACT_ICON_SIZE - CONTACT_ICON_GAP;
          const fontSize = type === 'email' ? 7 : 8.5;

          renderContactIcon(type, iconX, sidebarY + 1, 10);

          doc
            .font(bodyFont)
            .fontSize(fontSize)
            .fillColor(BODY_COLOR)
            .text(value, textX, sidebarY, {
              width: textWidth,
              lineGap: 2,
              lineBreak: false,
            });

          sidebarY = doc.y + 6;
        };

        addSidebarHeading('Contact');

        for (const detail of getContactDetails()) {
          addSidebarContact(detail.type, detail.value);
        }

        if (!isProfessional) return;

        if (sections.includes('skills')) {
          const visibleSkills = getSkillNames();

          if (visibleSkills.length) {
            sidebarY += 8;
            addSidebarHeading('Skills');

            for (const skill of visibleSkills) {
              addSidebarText(skill);
            }
          }
        }

        if (sections.includes('certifications') && certifications.length) {
          sidebarY += 8;
          addSidebarHeading('Certifications');

          for (const certification of certifications) {
            addSidebarText(certification.name);
          }
        }

        if (sections.includes('languages') && languages.length) {
          sidebarY += 8;
          addSidebarHeading('Languages');

          for (const language of languages) {
            addSidebarText(
              language.proficiency
                ? `${language.language} (${language.proficiency})`
                : language.language,
            );
          }
        }
      };

      const renderPhoto = () => {
        if (!photoBuffer || isTwoColumn) return;

        const photoX = mainX + mainWidth - PHOTO_SIZE;

        renderProfilePhoto(photoX, 45);
      };

      const renderSummary = () => {
        if (!summary) return;

        addHeading(summaryTitle);
        addText(summary);
      };

      const renderExperience = () => {
        if (!experiences.length) return;

        addHeading('Work experience');

        for (const item of experiences) {
          const experienceHeading = [item.jobTitle, item.companyName]
            .filter(Boolean)
            .join(' - ');

          const period = [
            formatDate(item.startDate),
            item.isCurrent ? 'Present' : formatDate(item.endDate),
          ]
            .filter(Boolean)
            .join(' - ');

          const experienceDetails = [
            options.includeEmploymentType === false
              ? ''
              : formatEmploymentType(item.employmentType),
            period,
          ].filter(Boolean);

          renderInlineItem(experienceHeading, experienceDetails);

          // Add breathing room between the heading and description.
          if (item.description) {
            doc.y += 4;
            addText(item.description);
          }

          // Add spacing before the next experience item.
          doc.y += 7;
        }
      };

      const renderEducation = () => {
        if (!educations.length) return;

        addHeading('Education');

        for (const item of educations) {
          const educationTitle = [item.degree, item.fieldOfStudy]
            .filter(Boolean)
            .join(' - ');

          const educationPeriod = [
            formatDate(item.startDate),
            formatDate(item.endDate),
          ]
            .filter(Boolean)
            .join(' - ');

          const educationDetails = [educationTitle, educationPeriod]
            .filter(Boolean)
            .join(' | ');

          addItemHeading(item.institutionName ?? '');

          if (educationDetails) {
            addText(educationDetails, {
              size: 9,
              color: MUTED_COLOR,
            });
          }

          if (item.description) {
            addText(item.description);
          }

          doc.moveDown(0.5);
        }
      };

      const renderSkills = () => {
        const visibleSkills = getSkillNames();

        if (!visibleSkills.length) return;

        addHeading('Skills');
        addText(visibleSkills.join(' • '));
      };

      const renderCertifications = () => {
        if (!certifications.length) return;

        addHeading('Certifications');

        for (const item of certifications) {
          const certificationDetails = [
            item.issuingOrganization ?? '',
            item.issueDate ? `Issued: ${formatDate(item.issueDate)}` : '',
            item.expirationDate
              ? `Expires: ${formatDate(item.expirationDate)}`
              : '',
          ];

          renderInlineItem(item.name ?? '', certificationDetails);

          const credentialDetails = [
            item.credentialId ? `Credential ID: ${item.credentialId}` : '',
            item.credentialUrl ? `Credential URL: ${item.credentialUrl}` : '',
          ].filter(Boolean);

          if (credentialDetails.length) {
            addText(credentialDetails.join(' | '), {
              color: MUTED_COLOR,
              size: 8.5,
            });
          }

          doc.moveDown(0.4);
        }
      };

      const renderLanguages = () => {
        if (!languages.length) return;

        const languageLabels = languages.map((item) => {
          if (!item.proficiency) return item.language;
          return `${item.language} (${item.proficiency})`;
        });

        addHeading('Languages');
        addText(languageLabels.filter(Boolean).join(' • '));
      };

      const renderSection = (section: CvSectionId) => {
        switch (section) {
          case 'summary':
            renderSummary();
            break;
          case 'experience':
            renderExperience();
            break;
          case 'education':
            renderEducation();
            break;
          case 'skills':
            renderSkills();
            break;
          case 'certifications':
            renderCertifications();
            break;
          case 'languages':
            renderLanguages();
            break;
        }
      };

      renderSidebar();

      // Restore the main content cursor after rendering the sidebar.
      doc.x = mainX;
      doc.y = 45;

      renderPhoto();
      renderHeader();

      // The order of options.sections determines their order in the PDF.
      for (const section of sections) {
        if (
          isProfessional &&
          ['skills', 'certifications', 'languages'].includes(section)
        ) {
          continue;
        }

        renderSection(section);
      }

      doc.end();
    });
  }

  private async loadProfilePhoto(
    photoPath?: string | null,
  ): Promise<Buffer | null> {
    if (!photoPath) {
      return null;
    }

    const extension = extname(photoPath).toLowerCase();

    // PDFKit supports JPEG and PNG images.
    if (!['.jpg', '.jpeg', '.png'].includes(extension)) {
      return null;
    }

    const storageRoot = resolve(
      process.env.CV_UPLOAD_DIR ?? resolve(process.cwd(), 'uploads'),
    );

    const filePath = resolve(storageRoot, photoPath);

    if (!filePath.startsWith(`${storageRoot}${sep}`)) {
      return null;
    }

    try {
      return await readFile(filePath);
    } catch {
      return null;
    }
  }
}
