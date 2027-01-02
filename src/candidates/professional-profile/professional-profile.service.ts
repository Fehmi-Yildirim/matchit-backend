import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  UpsertProfileTranslationDto,
  CreateCourseDto,
  UpdateCourseDto,
  CreateWorkExperienceDto,
  UpdateWorkExperienceDto,
  CreateEducationDto,
  UpdateEducationDto,
  CreateCertificationDto,
  UpdateCertificationDto,
  CreateLanguageDto,
  UpdateLanguageDto,
} from './dto';

@Injectable()
export class ProfessionalProfileService {
  constructor(private readonly prisma: PrismaService) {}

  private async getCandidate(userId: string) {
    const candidate = await this.prisma.candidate.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate profile not found');
    }

    return candidate;
  }

  private toDate(value?: string | null): Date | null | undefined {
    if (value === undefined) return undefined;
    if (value === null) return null;
    return new Date(value);
  }

  private validateDateRange(
    startDate?: Date | null,
    endDate?: Date | null,
    field = 'Date',
  ) {
    if (startDate && endDate && startDate > endDate) {
      throw new ConflictException(
        `${field} cannot be earlier than the start date`,
      );
    }
  }

  private handleUniqueError(error: unknown): never {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('This record already exists');
    }

    throw error;
  }

  // ---------------------------------------------------------------------------
  // Complete professional profile
  // ---------------------------------------------------------------------------

  async getProfessionalProfile(userId: string) {
    const candidate = await this.getCandidate(userId);

    const [
      workExperiences,
      educations,
      certifications,
      languages,
      profileTranslations,
      courses,
    ] = await Promise.all([
      this.prisma.workExperience.findMany({
        where: { candidateId: candidate.id },
        include: {
          translations: {
            orderBy: { locale: 'asc' },
          },
        },
        orderBy: { startDate: 'desc' },
      }),
      this.prisma.education.findMany({
        where: { candidateId: candidate.id },
        orderBy: { startDate: 'desc' },
      }),
      this.prisma.certification.findMany({
        where: { candidateId: candidate.id },
        orderBy: { issueDate: 'desc' },
      }),
      this.prisma.candidateLanguage.findMany({
        where: { candidateId: candidate.id },
        orderBy: { language: 'asc' },
      }),
      this.prisma.candidateProfileTranslation.findMany({
        where: { candidateId: candidate.id },
        orderBy: { locale: 'asc' },
      }),
      this.prisma.candidateCourse.findMany({
        where: { candidateId: candidate.id },
        include: {
          translations: {
            orderBy: { locale: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      workExperiences,
      educations,
      certifications,
      languages,
      profileTranslations,
      courses,
    };
  }

  // ---------------------------------------------------------------------------
  // Work experience
  // ---------------------------------------------------------------------------

  async findWorkExperiences(userId: string) {
    const candidate = await this.getCandidate(userId);

    return this.prisma.workExperience.findMany({
      where: { candidateId: candidate.id },
      include: {
        translations: {
          orderBy: { locale: 'asc' },
        },
      },
      orderBy: { startDate: 'desc' },
    });
  }

  async createWorkExperience(userId: string, dto: CreateWorkExperienceDto) {
    const candidate = await this.getCandidate(userId);

    const startDate = new Date(dto.startDate);
    const isCurrent = dto.isCurrent ?? false;
    const endDate = isCurrent ? null : this.toDate(dto.endDate);

    this.validateDateRange(startDate, endDate, 'End date');

    return this.prisma.workExperience.create({
      data: {
        candidateId: candidate.id,
        employmentType: dto.employmentType,
        startDate,
        endDate,
        isCurrent,
        translations: {
          create: dto.translations.map((translation) => ({
            locale: translation.locale,
            jobTitle: translation.jobTitle.trim(),
            companyName: translation.companyName.trim(),
            description: translation.description?.trim(),
          })),
        },
      },
      include: {
        translations: {
          orderBy: { locale: 'asc' },
        },
      },
    });
  }

  async updateWorkExperience(
    userId: string,
    id: string,
    dto: UpdateWorkExperienceDto,
  ) {
    const candidate = await this.getCandidate(userId);

    const existing = await this.prisma.workExperience.findFirst({
      where: { id, candidateId: candidate.id },
    });

    if (!existing) {
      throw new NotFoundException('Work experience not found');
    }

    const startDate =
      dto.startDate !== undefined
        ? new Date(dto.startDate)
        : existing.startDate;

    const isCurrent = dto.isCurrent ?? existing.isCurrent;

    const endDate = isCurrent
      ? null
      : dto.endDate !== undefined
        ? this.toDate(dto.endDate)
        : existing.endDate;

    this.validateDateRange(startDate, endDate, 'End date');

    return this.prisma.workExperience.update({
      where: { id: existing.id },
      data: {
        employmentType: dto.employmentType,
        startDate: dto.startDate !== undefined ? startDate : undefined,
        endDate,
        isCurrent,
        ...(dto.translations !== undefined
          ? {
              translations: {
                deleteMany: {},
                create: dto.translations.map((translation) => ({
                  locale: translation.locale,
                  jobTitle: translation.jobTitle.trim(),
                  companyName: translation.companyName.trim(),
                  description: translation.description?.trim(),
                })),
              },
            }
          : {}),
      },
      include: {
        translations: {
          orderBy: { locale: 'asc' },
        },
      },
    });
  }

  async removeWorkExperience(userId: string, id: string) {
    const candidate = await this.getCandidate(userId);

    const existing = await this.prisma.workExperience.findFirst({
      where: { id, candidateId: candidate.id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Work experience not found');
    }

    await this.prisma.workExperience.delete({
      where: { id: existing.id },
    });

    return { message: 'Work experience deleted successfully' };
  }

  // ---------------------------------------------------------------------------
  // Education
  // ---------------------------------------------------------------------------

  async findEducations(userId: string) {
    const candidate = await this.getCandidate(userId);

    return this.prisma.education.findMany({
      where: { candidateId: candidate.id },
      orderBy: { startDate: 'desc' },
    });
  }

  async createEducation(userId: string, dto: CreateEducationDto) {
    const candidate = await this.getCandidate(userId);

    const startDate = this.toDate(dto.startDate);
    const endDate = this.toDate(dto.endDate);

    this.validateDateRange(startDate, endDate, 'Education end date');

    return this.prisma.education.create({
      data: {
        candidateId: candidate.id,
        institutionName: dto.institutionName,
        degree: dto.degree,
        fieldOfStudy: dto.fieldOfStudy,
        startDate,
        endDate,
        description: dto.description,
      },
    });
  }

  async updateEducation(userId: string, id: string, dto: UpdateEducationDto) {
    const candidate = await this.getCandidate(userId);

    const existing = await this.prisma.education.findFirst({
      where: { id, candidateId: candidate.id },
    });

    if (!existing) {
      throw new NotFoundException('Education not found');
    }

    const startDate =
      dto.startDate !== undefined
        ? this.toDate(dto.startDate)
        : existing.startDate;

    const endDate =
      dto.endDate !== undefined ? this.toDate(dto.endDate) : existing.endDate;

    this.validateDateRange(startDate, endDate, 'Education end date');

    return this.prisma.education.update({
      where: { id: existing.id },
      data: {
        institutionName: dto.institutionName,
        degree: dto.degree,
        fieldOfStudy: dto.fieldOfStudy,
        startDate: dto.startDate !== undefined ? startDate : undefined,
        endDate: dto.endDate !== undefined ? endDate : undefined,
        description: dto.description,
      },
    });
  }

  async removeEducation(userId: string, id: string) {
    const candidate = await this.getCandidate(userId);

    const existing = await this.prisma.education.findFirst({
      where: { id, candidateId: candidate.id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Education not found');
    }

    await this.prisma.education.delete({
      where: { id: existing.id },
    });

    return { message: 'Education deleted successfully' };
  }

  // ---------------------------------------------------------------------------
  // Certifications
  // ---------------------------------------------------------------------------

  async findCertifications(userId: string) {
    const candidate = await this.getCandidate(userId);

    return this.prisma.certification.findMany({
      where: { candidateId: candidate.id },
      orderBy: { issueDate: 'desc' },
    });
  }

  async createCertification(userId: string, dto: CreateCertificationDto) {
    const candidate = await this.getCandidate(userId);

    const issueDate = this.toDate(dto.issueDate);
    const expirationDate = this.toDate(dto.expirationDate);

    this.validateDateRange(issueDate, expirationDate, 'Expiration date');

    return this.prisma.certification.create({
      data: {
        candidateId: candidate.id,
        name: dto.name,
        issuingOrganization: dto.issuingOrganization,
        issueDate,
        expirationDate,
        credentialId: dto.credentialId,
        credentialUrl: dto.credentialUrl,
      },
    });
  }

  async updateCertification(
    userId: string,
    id: string,
    dto: UpdateCertificationDto,
  ) {
    const candidate = await this.getCandidate(userId);

    const existing = await this.prisma.certification.findFirst({
      where: { id, candidateId: candidate.id },
    });

    if (!existing) {
      throw new NotFoundException('Certification not found');
    }

    const issueDate =
      dto.issueDate !== undefined
        ? this.toDate(dto.issueDate)
        : existing.issueDate;

    const expirationDate =
      dto.expirationDate !== undefined
        ? this.toDate(dto.expirationDate)
        : existing.expirationDate;

    this.validateDateRange(issueDate, expirationDate, 'Expiration date');

    return this.prisma.certification.update({
      where: { id: existing.id },
      data: {
        name: dto.name,
        issuingOrganization: dto.issuingOrganization,
        issueDate: dto.issueDate !== undefined ? issueDate : undefined,
        expirationDate:
          dto.expirationDate !== undefined ? expirationDate : undefined,
        credentialId: dto.credentialId,
        credentialUrl: dto.credentialUrl,
      },
    });
  }

  async removeCertification(userId: string, id: string) {
    const candidate = await this.getCandidate(userId);

    const existing = await this.prisma.certification.findFirst({
      where: { id, candidateId: candidate.id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Certification not found');
    }

    await this.prisma.certification.delete({
      where: { id: existing.id },
    });

    return { message: 'Certification deleted successfully' };
  }

  // ---------------------------------------------------------------------------
  // Languages
  // ---------------------------------------------------------------------------

  async findLanguages(userId: string) {
    const candidate = await this.getCandidate(userId);

    return this.prisma.candidateLanguage.findMany({
      where: { candidateId: candidate.id },
      orderBy: { language: 'asc' },
    });
  }

  async createLanguage(userId: string, dto: CreateLanguageDto) {
    const candidate = await this.getCandidate(userId);
    const language = dto.language.trim();

    try {
      return await this.prisma.candidateLanguage.create({
        data: {
          candidateId: candidate.id,
          language,
          proficiency: dto.proficiency,
        },
      });
    } catch (error) {
      this.handleUniqueError(error);
    }
  }

  async updateLanguage(userId: string, id: string, dto: UpdateLanguageDto) {
    const candidate = await this.getCandidate(userId);

    const existing = await this.prisma.candidateLanguage.findFirst({
      where: { id, candidateId: candidate.id },
    });

    if (!existing) {
      throw new NotFoundException('Language not found');
    }

    const language =
      dto.language !== undefined ? dto.language.trim() : undefined;

    if (language !== undefined) {
      const duplicate = await this.prisma.candidateLanguage.findFirst({
        where: {
          candidateId: candidate.id,
          language: {
            equals: language,
            mode: 'insensitive',
          },
          NOT: { id: existing.id },
        },
      });

      if (duplicate) {
        throw new ConflictException('This language is already in your profile');
      }
    }

    try {
      return await this.prisma.candidateLanguage.update({
        where: { id: existing.id },
        data: {
          language,
          proficiency: dto.proficiency,
        },
      });
    } catch (error) {
      this.handleUniqueError(error);
    }
  }

  async removeLanguage(userId: string, id: string) {
    const candidate = await this.getCandidate(userId);

    const existing = await this.prisma.candidateLanguage.findFirst({
      where: { id, candidateId: candidate.id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Language not found');
    }

    await this.prisma.candidateLanguage.delete({
      where: { id: existing.id },
    });

    return { message: 'Language deleted successfully' };
  }

  // ---------------------------------------------------------------------------
  // Candidate profile translations
  // ---------------------------------------------------------------------------

  async findProfileTranslations(userId: string) {
    const candidate = await this.getCandidate(userId);

    return this.prisma.candidateProfileTranslation.findMany({
      where: { candidateId: candidate.id },
      orderBy: { locale: 'asc' },
    });
  }

  async upsertProfileTranslation(
    userId: string,
    dto: UpsertProfileTranslationDto,
  ) {
    const candidate = await this.getCandidate(userId);

    return this.prisma.candidateProfileTranslation.upsert({
      where: {
        candidateId_locale: {
          candidateId: candidate.id,
          locale: dto.locale,
        },
      },
      create: {
        candidateId: candidate.id,
        locale: dto.locale,
        headline: dto.headline,
        summary: dto.summary,
        competencies: dto.competencies ?? [],
        interests: dto.interests ?? [],
      },
      update: {
        headline: dto.headline,
        summary: dto.summary,
        competencies: dto.competencies,
        interests: dto.interests,
      },
    });
  }

  async removeProfileTranslation(userId: string, locale: string) {
    if (!['nl', 'en'].includes(locale)) {
      throw new BadRequestException('Unsupported profile translation locale');
    }

    const candidate = await this.getCandidate(userId);

    const result = await this.prisma.candidateProfileTranslation.deleteMany({
      where: {
        candidateId: candidate.id,
        locale,
      },
    });

    if (result.count === 0) {
      throw new NotFoundException('Profile translation not found');
    }

    return {
      message: 'Profile translation deleted successfully',
    };
  }

  // ---------------------------------------------------------------------------
  // Courses
  // ---------------------------------------------------------------------------

  async findCourses(userId: string) {
    const candidate = await this.getCandidate(userId);

    return this.prisma.candidateCourse.findMany({
      where: {
        candidateId: candidate.id,
      },
      include: {
        translations: {
          orderBy: {
            locale: 'asc',
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async createCourse(userId: string, dto: CreateCourseDto) {
    const candidate = await this.getCandidate(userId);

    return this.prisma.candidateCourse.create({
      data: {
        candidateId: candidate.id,
        translations: {
          create: dto.translations.map((translation) => ({
            locale: translation.locale,
            name: translation.name.trim(),
            institution: translation.institution?.trim(),
            description: translation.description,
          })),
        },
      },
      include: {
        translations: {
          orderBy: {
            locale: 'asc',
          },
        },
      },
    });
  }

  async updateCourse(userId: string, id: string, dto: UpdateCourseDto) {
    const candidate = await this.getCandidate(userId);

    const existing = await this.prisma.candidateCourse.findFirst({
      where: {
        id,
        candidateId: candidate.id,
      },
      select: {
        id: true,
      },
    });

    if (!existing) {
      throw new NotFoundException('Course not found');
    }

    return this.prisma.candidateCourse.update({
      where: {
        id: existing.id,
      },
      data: dto.translations
        ? {
            translations: {
              deleteMany: {},
              create: dto.translations.map((translation) => ({
                locale: translation.locale,
                name: translation.name.trim(),
                institution: translation.institution?.trim(),
                description: translation.description,
              })),
            },
          }
        : {},
      include: {
        translations: {
          orderBy: {
            locale: 'asc',
          },
        },
      },
    });
  }

  async removeCourse(userId: string, id: string) {
    const candidate = await this.getCandidate(userId);

    const existing = await this.prisma.candidateCourse.findFirst({
      where: {
        id,
        candidateId: candidate.id,
      },
      select: {
        id: true,
      },
    });

    if (!existing) {
      throw new NotFoundException('Course not found');
    }

    await this.prisma.candidateCourse.delete({
      where: {
        id: existing.id,
      },
    });

    return {
      message: 'Course deleted successfully',
    };
  }
}
