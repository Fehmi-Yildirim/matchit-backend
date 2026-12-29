import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { CloudinaryService } from '../../cloudinary/cloudinary.service';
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

const BODY_COLOR = '#222222';
const MUTED_COLOR = '#666666';

@Injectable()
export class CvPdfService {
  constructor(private readonly cloudinaryService: CloudinaryService) {}

  async generate(profile: CvProfile, options: GenerateCvDto): Promise<Buffer> {
    const template = getCvTemplate(options.template ?? 'modern');
    const layout = template.layoutConfig;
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

    const pageWidth = layout.page.width;

    const mainX = isTwoColumn
      ? layout.page.marginLeft +
        layout.columns.sidebarWidth +
        layout.columns.gap
      : layout.page.marginLeft;

    const mainWidth = isTwoColumn
      ? pageWidth - mainX - layout.page.marginRight
      : pageWidth - layout.page.marginLeft - layout.page.marginRight;

    const photoBuffer = options.includePhoto
      ? await this.loadProfilePhoto(profile.photoPublicId, profile.photoPath)
      : null;

    const doc = new PDFDocument({
      size: 'A4',
      margins: {
        top: layout.page.marginTop,
        bottom: layout.page.marginBottom,
        left: mainX,
        right: layout.page.marginRight,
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
            lineGap: options.lineGap ?? layout.typography.lineGap,
          });
      };

      const addHeading = (title: string) => {
        const headingText =
          template.sectionHeadingStyle === 'uppercase'
            ? title.toUpperCase()
            : title;

        doc.moveDown(layout.spacing.sectionBefore);

        doc
          .font(boldFont)
          .fontSize(layout.typography.sectionHeadingSize)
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

          doc.moveDown(layout.spacing.sectionAfterDivider);
        } else {
          doc.moveDown(layout.spacing.sectionAfterHeading);
        }
      };

      const addItemHeading = (value: string) => {
        if (!value) return;

        doc
          .font(boldFont)
          .fontSize(layout.typography.itemHeadingSize)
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
        size = layout.contact.iconSize,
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
            .fontSize(layout.typography.itemHeadingSize)
            .fillColor(BODY_COLOR)
            .text(heading, {
              width: mainWidth,
              continued: Boolean(detailsText),
            });
        }

        if (detailsText) {
          doc
            .font(bodyFont)
            .fontSize(layout.typography.metadataSize)
            .fillColor(MUTED_COLOR)
            .text(`${heading ? ' | ' : ''}${detailsText}`, {
              width: mainWidth,
            });
        }
      };

      const renderProfilePhoto = (x: number, y: number) => {
        if (!photoBuffer) return;

        const photoSize = layout.photo.size;
        const centerX = x + photoSize / 2;
        const centerY = y + photoSize / 2;
        const radius = photoSize / 2;

        doc.save();
        doc.circle(centerX, centerY, radius).clip();

        doc.image(photoBuffer, x, y, {
          cover: [photoSize, photoSize],
          align: 'center',
          valign: 'center',
        });

        doc.restore();

        doc.save();
        doc
          .circle(centerX, centerY, radius - layout.photo.borderWidth / 2)
          .lineWidth(layout.photo.borderWidth)
          .strokeColor(layout.photo.borderColor)
          .stroke();

        doc.restore();
      };

      const renderHeader = () => {
        const headerWidth = Math.max(
          0,
          photoBuffer ? mainWidth - layout.photo.size - 16 : mainWidth,
        );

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

            doc
              .font(bodyFont)
              .fontSize(layout.typography.metadataSize)
              .fillColor(MUTED_COLOR);

            const iconWidth = layout.contact.iconSize;
            const iconGap = layout.contact.iconGap;
            const itemGap = 18;
            const availableTextWidth = Math.max(
              0,
              headerWidth - iconWidth - iconGap,
            );

            const items = contactDetails.map((detail) => {
              const measuredTextWidth = doc.widthOfString(detail.value);
              const textWidth = Math.min(measuredTextWidth, availableTextWidth);

              const textHeight = doc.heightOfString(detail.value, {
                width: textWidth,
                lineGap: 1,
              });

              return {
                ...detail,
                textWidth,
                textHeight,
                width: iconWidth + iconGap + textWidth,
              };
            });

            const rows: (typeof items)[] = [];
            let currentRow: typeof items = [];
            let currentRowWidth = 0;

            for (const item of items) {
              const requiredWidth =
                currentRowWidth +
                (currentRow.length > 0 ? itemGap : 0) +
                item.width;

              if (currentRow.length > 0 && requiredWidth > headerWidth) {
                rows.push(currentRow);
                currentRow = [];
                currentRowWidth = 0;
              }

              currentRow.push(item);
              currentRowWidth +=
                item.width + (currentRow.length > 1 ? itemGap : 0);
            }

            if (currentRow.length > 0) {
              rows.push(currentRow);
            }

            for (const row of rows) {
              const totalItemsWidth = row.reduce(
                (total, item) => total + item.width,
                0,
              );

              const remainingWidth = Math.max(0, headerWidth - totalItemsWidth);

              const gap =
                template.headerAlignment === 'left' && row.length > 1
                  ? remainingWidth / (row.length - 1)
                  : itemGap;

              const rowWidth =
                totalItemsWidth + gap * Math.max(0, row.length - 1);

              let itemX =
                template.headerAlignment === 'center'
                  ? mainX + (headerWidth - rowWidth) / 2
                  : mainX;

              const rowHeight = Math.max(
                iconWidth,
                ...row.map((item) => item.textHeight),
              );

              const contactY = doc.y;

              for (const item of row) {
                const textY = contactY + (rowHeight - item.textHeight) / 2;

                // Align every contact icon with the bottom of its text.
                const iconY = textY + item.textHeight - iconWidth;

                renderContactIcon(item.type, itemX, iconY);

                doc
                  .font(bodyFont)
                  .fontSize(layout.typography.metadataSize)
                  .fillColor(MUTED_COLOR)
                  .text(item.value, itemX + iconWidth + iconGap, textY, {
                    width: item.textWidth,
                    lineGap: 1,
                  });

                itemX += item.width + gap;
              }

              doc.y = contactY + rowHeight + 3;
              doc.x = mainX;
            }
          }
        }

        doc.moveDown(0.5);
      };

      const renderSidebar = () => {
        if (!isTwoColumn) return;

        const sidebarX = layout.page.marginLeft;
        const sidebarTextWidth = layout.columns.sidebarWidth - 18;
        const sidebarColor = template.id === 'creative' ? '#f3edff' : '#f1f5f9';

        doc
          .save()
          .rect(
            0,
            0,
            layout.columns.sidebarWidth + layout.page.marginLeft + 5,
            doc.page.height,
          )
          .fill(sidebarColor)
          .restore();

        let sidebarY = layout.photo.sidebarTop;

        if (photoBuffer) {
          const photoX =
            (layout.columns.sidebarWidth - layout.photo.size) / 2 +
            layout.photo.sidebarOffsetX;

          renderProfilePhoto(photoX, sidebarY);
          sidebarY += layout.photo.size + layout.photo.sidebarGap;
        }

        const addSidebarHeading = (title: string) => {
          doc
            .font(boldFont)
            .fontSize(layout.typography.sidebarHeadingSize)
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
            .fontSize(layout.typography.sidebarBodySize)
            .fillColor(BODY_COLOR)
            .text(value, sidebarX + 9, sidebarY, {
              width: sidebarTextWidth,
              lineGap: layout.typography.lineGap,
            });

          sidebarY = doc.y + 6;
        };

        const addSidebarContact = (
          type: ContactIconType,
          value?: string | null,
        ) => {
          if (!value) return;

          const iconSize = layout.contact.iconSize;
          const iconX = sidebarX + 9;
          const textX = iconX + iconSize + layout.contact.iconGap;
          const textWidth =
            sidebarTextWidth - iconSize - layout.contact.iconGap;

          const fontSize =
            type === 'email'
              ? layout.typography.sidebarEmailSize
              : layout.typography.sidebarBodySize;

          doc.font(bodyFont).fontSize(fontSize);

          const textHeight = doc.heightOfString(value, {
            width: textWidth,
            lineGap: layout.typography.lineGap,
          });

          // Apply the same bottom-alignment rule to every sidebar contact icon.
          const iconY = sidebarY + textHeight - iconSize;

          renderContactIcon(type, iconX, iconY);

          doc
            .font(bodyFont)
            .fontSize(fontSize)
            .fillColor(BODY_COLOR)
            .text(value, textX, sidebarY, {
              width: textWidth,
              lineGap: layout.typography.lineGap,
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

        const photoX = mainX + mainWidth - layout.photo.size;

        renderProfilePhoto(photoX, layout.page.marginTop);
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

          if (item.description) {
            doc.y += layout.spacing.itemDescriptionBefore;
            addText(item.description);
          }

          if (item !== experiences[experiences.length - 1]) {
            doc.y += layout.spacing.experienceItemAfter;
          }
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
              size: layout.typography.metadataSize,
              color: MUTED_COLOR,
            });
          }

          if (item.description) {
            addText(item.description);
          }

          if (item !== educations[educations.length - 1]) {
            doc.moveDown(layout.spacing.educationItemAfter);
          }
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
              size: layout.typography.sidebarBodySize,
            });
          }

          if (item !== certifications[certifications.length - 1]) {
            doc.moveDown(layout.spacing.certificationItemAfter);
          }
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
      doc.y = layout.page.marginTop;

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
    photoPublicId?: string | null,
    photoPath?: string | null,
  ): Promise<Buffer | null> {
    if (photoPublicId) {
      try {
        const photo = await this.cloudinaryService.getPhoto(photoPublicId);

        // PDFKit supports JPEG and PNG, but not WebP.
        if (!['image/jpeg', 'image/png'].includes(photo.mimeType)) {
          return null;
        }

        const chunks: Uint8Array[] = [];

        for await (const chunk of photo.stream) {
          chunks.push(Buffer.from(chunk));
        }

        return Buffer.concat(chunks);
      } catch {
        return null;
      }
    }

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
