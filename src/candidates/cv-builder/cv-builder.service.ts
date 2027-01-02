import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { GenerateCvDto, CvSectionId } from './dto/generate-cv.dto';
import { CV_TEMPLATES, getCvTemplate } from './cv-template.registry';

const DEFAULT_SECTIONS: CvSectionId[] = [
  'summary',
  'experience',
  'education',
  'skills',
  'certifications',
  'languages',
];

@Injectable()
export class CvBuilderService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        firstName: true,
        lastName: true,
        email: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Candidate profile not found');
    }

    const candidate = await this.prisma.candidate.findUnique({
      where: { userId },
      select: {
        headline: true,
        summary: true,
        location: true,
        photoPath: true,
        photoPublicId: true,
        workExperiences: {
          orderBy: { startDate: 'desc' },
          select: {
            employmentType: true,
            startDate: true,
            endDate: true,
            isCurrent: true,
            translations: {
              orderBy: { locale: 'asc' },
              select: {
                locale: true,
                jobTitle: true,
                companyName: true,
                description: true,
              },
            },
          },
        },
        educations: {
          orderBy: { startDate: 'desc' },
          select: {
            institutionName: true,
            degree: true,
            fieldOfStudy: true,
            startDate: true,
            endDate: true,
            description: true,
          },
        },
        certifications: {
          orderBy: { issueDate: 'desc' },
          select: {
            name: true,
            issuingOrganization: true,
            issueDate: true,
            expirationDate: true,
            credentialId: true,
            credentialUrl: true,
          },
        },
        languages: {
          select: {
            language: true,
            proficiency: true,
          },
        },
        candidateSkills: {
          select: {
            proficiencyLevel: true,
            yearsOfExperience: true,
            skill: {
              select: {
                name: true,
                category: true,
              },
            },
          },
        },
      },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate profile not found');
    }

    const workExperiences = candidate.workExperiences.map((experience) => {
      const translation = experience.translations[0];

      return {
        ...experience,
        jobTitle: translation?.jobTitle ?? '',
        companyName: translation?.companyName ?? '',
        description: translation?.description ?? null,
      };
    });

    return {
      personalInfo: {
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        location: candidate.location,
      },
      photoPath: candidate.photoPath,
      photoPublicId: candidate.photoPublicId,
      headline: candidate.headline,
      summary: candidate.summary,
      workExperiences,
      educations: candidate.educations,
      certifications: candidate.certifications,
      languages: candidate.languages,
      skills: candidate.candidateSkills,
    };
  }

  async getBuilderData(userId: string) {
    const profile = await this.getProfile(userId);
    const { photoPath, photoPublicId, ...publicProfile } = profile;
    const hasPhoto = Boolean(photoPublicId || photoPath);

    return {
      profile: {
        ...publicProfile,
        photoUrl: hasPhoto ? '/api/v1/candidates/me/photo' : null,
      },
      templates: CV_TEMPLATES,
    };
  }

  async getPreviewData(userId: string, options: GenerateCvDto) {
    const profile = await this.getProfile(userId);
    const content = options.content;
    const hasPhoto = Boolean(profile.photoPublicId || profile.photoPath);

    return {
      template: getCvTemplate(options.template ?? 'modern'),
      sections: options.sections ?? DEFAULT_SECTIONS,
      personalInfo: profile.personalInfo,
      photoUrl:
        options.includePhoto && hasPhoto ? '/api/v1/candidates/me/photo' : null,
      includePhoto: options.includePhoto ?? false,
      includeEmploymentType: options.includeEmploymentType ?? true,
      headline: content?.headline ?? profile.headline,
      summaryTitle: content?.summaryTitle ?? 'Professional summary',
      summary: content?.summary ?? profile.summary,
      workExperiences: content?.experience ?? profile.workExperiences,
      educations: content?.education ?? profile.educations,
      skills:
        content?.skills ??
        profile.skills.map((item) => ({
          name: item.skill.name,
        })),
      certifications: content?.certifications ?? profile.certifications,
      languages: content?.languages ?? profile.languages,
    };
  }
}
