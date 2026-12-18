import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { GenerateCvDto } from './dto/generate-cv.dto';
import { getCvTemplate } from './cv-template.registry';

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
    const [profile, templates] = await Promise.all([
      this.getProfile(userId),
      Promise.resolve(
        ['modern', 'professional', 'minimal'].map((id) =>
          getCvTemplate(id as 'modern' | 'professional' | 'minimal'),
        ),
      ),
    ]);

    return { profile, templates };
  }
}
