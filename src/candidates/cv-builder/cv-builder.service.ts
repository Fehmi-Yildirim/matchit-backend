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
        candidate: {
          select: {
            headline: true,
            summary: true,
            location: true,
            photoPath: true,
            photoPublicId: true,
            workExperiences: {
              orderBy: { startDate: 'desc' },
              select: {
                jobTitle: true,
                companyName: true,
                employmentType: true,
                startDate: true,
                endDate: true,
                isCurrent: true,
                description: true,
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
        },
      },
    });

    if (!user?.candidate) {
      throw new NotFoundException('Candidate profile not found');
    }

    return {
      personalInfo: {
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        location: user.candidate.location,
      },
      photoPath: user.candidate.photoPath,
      photoPublicId: user.candidate.photoPublicId,
      headline: user.candidate.headline,
      summary: user.candidate.summary,
      workExperiences: user.candidate.workExperiences,
      educations: user.candidate.educations,
      certifications: user.candidate.certifications,
      languages: user.candidate.languages,
      skills: user.candidate.candidateSkills,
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
