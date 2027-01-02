import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { LanguageProficiency } from '../../../generated/prisma/enums';
import { PrismaService } from '../../database/prisma.service';
import { ProfessionalProfileService } from './professional-profile.service';

describe('ProfessionalProfileService', () => {
  let service: ProfessionalProfileService;

  let prisma: {
    candidate: {
      findUnique: jest.Mock;
    };
    workExperience: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    education: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    certification: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    candidateLanguage: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
    candidateProfileTranslation: {
      findMany: jest.Mock;
      upsert: jest.Mock;
      deleteMany: jest.Mock;
    };
    candidateCourse: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };

  const userId = 'user-1';
  const candidateId = 'candidate-1';
  const recordId = 'record-1';

  beforeEach(() => {
    prisma = {
      candidate: {
        findUnique: jest.fn().mockResolvedValue({
          id: candidateId,
        }),
      },
      workExperience: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      education: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      certification: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      candidateLanguage: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      candidateProfileTranslation: {
        findMany: jest.fn().mockResolvedValue([]),
        upsert: jest.fn(),
        deleteMany: jest.fn(),
      },
      candidateCourse: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };

    service = new ProfessionalProfileService(
      prisma as unknown as PrismaService,
    );
  });

  describe('getProfessionalProfile', () => {
    it('returns all professional profile sections', async () => {
      const result = await service.getProfessionalProfile(userId);

      expect(result).toEqual({
        workExperiences: [],
        educations: [],
        certifications: [],
        languages: [],
        profileTranslations: [],
        courses: [],
      });

      expect(prisma.candidate.findUnique).toHaveBeenCalledWith({
        where: { userId },
        select: { id: true },
      });

      expect(prisma.workExperience.findMany).toHaveBeenCalledWith({
        where: { candidateId },
        include: {
          translations: {
            orderBy: { locale: 'asc' },
          },
        },
        orderBy: { startDate: 'desc' },
      });

      expect(prisma.education.findMany).toHaveBeenCalledWith({
        where: { candidateId },
        orderBy: { startDate: 'desc' },
      });

      expect(prisma.certification.findMany).toHaveBeenCalledWith({
        where: { candidateId },
        orderBy: { issueDate: 'desc' },
      });

      expect(prisma.candidateLanguage.findMany).toHaveBeenCalledWith({
        where: { candidateId },
        orderBy: { language: 'asc' },
      });

      expect(prisma.candidateProfileTranslation.findMany).toHaveBeenCalledWith({
        where: { candidateId },
        orderBy: { locale: 'asc' },
      });

      expect(prisma.candidateCourse.findMany).toHaveBeenCalledWith({
        where: { candidateId },
        include: {
          translations: {
            orderBy: { locale: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('returns profile translations and courses in the complete profile', async () => {
      const translations = [
        {
          id: 'translation-1',
          candidateId,
          locale: 'nl',
          headline: 'Softwareontwikkelaar',
        },
      ];

      const courses = [
        {
          id: 'course-1',
          candidateId,
          translations: [
            {
              locale: 'nl',
              name: 'React Training',
            },
          ],
        },
      ];

      prisma.candidateProfileTranslation.findMany.mockResolvedValue(
        translations,
      );
      prisma.candidateCourse.findMany.mockResolvedValue(courses);

      const result = await service.getProfessionalProfile(userId);

      expect(result.profileTranslations).toEqual(translations);
      expect(result.courses).toEqual(courses);
    });

    it('throws when the candidate profile does not exist', async () => {
      prisma.candidate.findUnique.mockResolvedValue(null);

      await expect(service.getProfessionalProfile(userId)).rejects.toThrow(
        NotFoundException,
      );

      expect(prisma.workExperience.findMany).not.toHaveBeenCalled();
      expect(
        prisma.candidateProfileTranslation.findMany,
      ).not.toHaveBeenCalled();
      expect(prisma.candidateCourse.findMany).not.toHaveBeenCalled();
    });
  });

  describe('work experiences', () => {
    it('returns work experiences with translations for the candidate', async () => {
      await service.findWorkExperiences(userId);

      expect(prisma.workExperience.findMany).toHaveBeenCalledWith({
        where: { candidateId },
        include: {
          translations: {
            orderBy: { locale: 'asc' },
          },
        },
        orderBy: { startDate: 'desc' },
      });
    });

    it('creates a work experience with translations', async () => {
      const dto = {
        translations: [
          {
            locale: 'nl',
            jobTitle: 'Software Engineer',
            companyName: 'MatchIT',
            description: 'Verantwoordelijk voor softwareontwikkeling',
          },
          {
            locale: 'en',
            jobTitle: 'Software Engineer',
            companyName: 'MatchIT',
            description: 'Responsible for software development',
          },
        ],
        startDate: '2024-01-01',
        isCurrent: true,
      };

      prisma.workExperience.create.mockResolvedValue({
        id: recordId,
        candidateId,
        startDate: new Date(dto.startDate),
        isCurrent: true,
        endDate: null,
        translations: dto.translations,
      });

      await service.createWorkExperience(userId, dto);

      expect(prisma.workExperience.create).toHaveBeenCalledWith({
        data: {
          candidateId,
          startDate: new Date(dto.startDate),
          isCurrent: true,
          endDate: null,
          translations: {
            create: [
              {
                locale: 'nl',
                jobTitle: 'Software Engineer',
                companyName: 'MatchIT',
                description: 'Verantwoordelijk voor softwareontwikkeling',
              },
              {
                locale: 'en',
                jobTitle: 'Software Engineer',
                companyName: 'MatchIT',
                description: 'Responsible for software development',
              },
            ],
          },
        },
        include: {
          translations: {
            orderBy: { locale: 'asc' },
          },
        },
      });
    });

    it('rejects an invalid date range', async () => {
      await expect(
        service.createWorkExperience(userId, {
          translations: [
            {
              locale: 'nl',
              jobTitle: 'Developer',
              companyName: 'MatchIT',
            },
          ],
          startDate: '2025-01-01',
          endDate: '2024-01-01',
          isCurrent: false,
        }),
      ).rejects.toThrow();
    });

    it('rejects updates to records not owned by the candidate', async () => {
      prisma.workExperience.findFirst.mockResolvedValue(null);

      await expect(
        service.updateWorkExperience(userId, recordId, {
          translations: [
            {
              locale: 'nl',
              jobTitle: 'Updated title',
              companyName: 'MatchIT',
            },
          ],
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('education', () => {
    it('creates an education record', async () => {
      const dto = {
        institutionName: 'University',
        degree: 'Bachelor',
        fieldOfStudy: 'Computer Science',
        startDate: '2020-09-01',
      };

      prisma.education.create.mockResolvedValue({
        id: recordId,
        ...dto,
      });

      await service.createEducation(userId, dto);

      expect(prisma.education.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          candidateId,
          institutionName: dto.institutionName,
          degree: dto.degree,
          fieldOfStudy: dto.fieldOfStudy,
          startDate: new Date(dto.startDate),
        }) as Record<string, unknown>,
      });
    });

    it('rejects updates to records not owned by the candidate', async () => {
      prisma.education.findFirst.mockResolvedValue(null);

      await expect(
        service.updateEducation(userId, recordId, {
          degree: 'Master',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('certifications', () => {
    it('creates a certification', async () => {
      const dto = {
        name: 'AWS Certified Developer',
        issuingOrganization: 'Amazon',
        issueDate: '2024-05-01',
      };

      prisma.certification.create.mockResolvedValue({
        id: recordId,
        ...dto,
      });

      await service.createCertification(userId, dto);

      expect(prisma.certification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          candidateId,
          name: dto.name,
          issuingOrganization: dto.issuingOrganization,
          issueDate: new Date(dto.issueDate),
        }) as Record<string, unknown>,
      });
    });

    it('rejects updates to records not owned by the candidate', async () => {
      prisma.certification.findFirst.mockResolvedValue(null);

      await expect(
        service.updateCertification(userId, recordId, {
          name: 'Updated certification',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('languages', () => {
    it('creates a language', async () => {
      const dto = {
        language: 'English',
        proficiency: LanguageProficiency.FLUENT,
      };

      prisma.candidateLanguage.create.mockResolvedValue({
        id: recordId,
        ...dto,
      });

      await service.createLanguage(userId, dto);

      expect(prisma.candidateLanguage.create).toHaveBeenCalledWith({
        data: {
          candidateId,
          language: dto.language,
          proficiency: dto.proficiency,
        },
      });
    });

    it('rejects duplicate languages', async () => {
      const prismaError = {
        code: 'P2002',
      };

      prisma.candidateLanguage.create.mockRejectedValue(prismaError);

      await expect(
        service.createLanguage(userId, {
          language: 'English',
          proficiency: LanguageProficiency.FLUENT,
        }),
      ).rejects.toThrow(ConflictException);

      expect(prisma.candidateLanguage.create).toHaveBeenCalledWith({
        data: {
          candidateId,
          language: 'English',
          proficiency: LanguageProficiency.FLUENT,
        },
      });
    });

    it('rejects updates to records not owned by the candidate', async () => {
      prisma.candidateLanguage.findFirst.mockResolvedValue(null);

      await expect(
        service.updateLanguage(userId, recordId, {
          proficiency: LanguageProficiency.NATIVE,
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('profile translations', () => {
    it('returns profile translations for the candidate', async () => {
      const translations = [
        {
          id: recordId,
          candidateId,
          locale: 'nl',
          headline: 'Softwareontwikkelaar',
        },
      ];

      prisma.candidateProfileTranslation.findMany.mockResolvedValue(
        translations,
      );

      const result = await service.findProfileTranslations(userId);

      expect(result).toEqual(translations);
      expect(prisma.candidateProfileTranslation.findMany).toHaveBeenCalledWith({
        where: { candidateId },
        orderBy: { locale: 'asc' },
      });
    });

    it('creates a profile translation', async () => {
      const dto = {
        locale: 'nl',
        headline: 'Softwareontwikkelaar',
        summary: 'Ervaren softwareontwikkelaar',
        competencies: ['React', 'TypeScript'],
        interests: ['Technology'],
      };

      prisma.candidateProfileTranslation.upsert.mockResolvedValue({
        id: recordId,
        candidateId,
        ...dto,
      });

      await service.upsertProfileTranslation(userId, dto);

      expect(prisma.candidateProfileTranslation.upsert).toHaveBeenCalledWith({
        where: {
          candidateId_locale: {
            candidateId,
            locale: 'nl',
          },
        },
        create: {
          candidateId,
          locale: 'nl',
          headline: dto.headline,
          summary: dto.summary,
          competencies: dto.competencies,
          interests: dto.interests,
        },
        update: {
          headline: dto.headline,
          summary: dto.summary,
          competencies: dto.competencies,
          interests: dto.interests,
        },
      });
    });

    it('updates an existing profile translation through upsert', async () => {
      const dto = {
        locale: 'en',
        headline: 'Software Developer',
      };

      prisma.candidateProfileTranslation.upsert.mockResolvedValue({
        id: recordId,
        candidateId,
        ...dto,
      });

      await service.upsertProfileTranslation(userId, dto);

      expect(prisma.candidateProfileTranslation.upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            candidateId_locale: {
              candidateId,
              locale: 'en',
            },
          },
          update: {
            headline: 'Software Developer',
          },
        }),
      );
    });

    it('deletes a Dutch profile translation', async () => {
      prisma.candidateProfileTranslation.deleteMany.mockResolvedValue({
        count: 1,
      });

      const result = await service.removeProfileTranslation(userId, 'nl');

      expect(result).toEqual({
        message: 'Profile translation deleted successfully',
      });

      expect(
        prisma.candidateProfileTranslation.deleteMany,
      ).toHaveBeenCalledWith({
        where: {
          candidateId,
          locale: 'nl',
        },
      });
    });

    it('deletes an English profile translation', async () => {
      prisma.candidateProfileTranslation.deleteMany.mockResolvedValue({
        count: 1,
      });

      const result = await service.removeProfileTranslation(userId, 'en');

      expect(result).toEqual({
        message: 'Profile translation deleted successfully',
      });

      expect(
        prisma.candidateProfileTranslation.deleteMany,
      ).toHaveBeenCalledWith({
        where: {
          candidateId,
          locale: 'en',
        },
      });
    });

    it('rejects unsupported profile translation locales', async () => {
      await expect(
        service.removeProfileTranslation(userId, 'de'),
      ).rejects.toThrow(BadRequestException);

      expect(
        prisma.candidateProfileTranslation.deleteMany,
      ).not.toHaveBeenCalled();

      expect(prisma.candidate.findUnique).not.toHaveBeenCalled();
    });

    it('throws when the profile translation does not exist', async () => {
      prisma.candidateProfileTranslation.deleteMany.mockResolvedValue({
        count: 0,
      });

      await expect(
        service.removeProfileTranslation(userId, 'nl'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('courses', () => {
    it('returns courses with translations for the candidate', async () => {
      const courses = [
        {
          id: recordId,
          candidateId,
          translations: [
            {
              locale: 'nl',
              name: 'React Training',
            },
          ],
        },
      ];

      prisma.candidateCourse.findMany.mockResolvedValue(courses);

      const result = await service.findCourses(userId);

      expect(result).toEqual(courses);
      expect(prisma.candidateCourse.findMany).toHaveBeenCalledWith({
        where: { candidateId },
        include: {
          translations: {
            orderBy: { locale: 'asc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      });
    });

    it('creates a course with translations', async () => {
      const dto = {
        translations: [
          {
            locale: 'nl',
            name: 'React Training',
            institution: 'Tech Academy',
            description: 'Advanced React course',
          },
          {
            locale: 'en',
            name: 'React Training',
            institution: 'Tech Academy',
            description: 'Advanced React course',
          },
        ],
      };

      prisma.candidateCourse.create.mockResolvedValue({
        id: recordId,
        candidateId,
        translations: dto.translations,
      });

      await service.createCourse(userId, dto);

      expect(prisma.candidateCourse.create).toHaveBeenCalledWith({
        data: {
          candidateId,
          translations: {
            create: [
              {
                locale: 'nl',
                name: 'React Training',
                institution: 'Tech Academy',
                description: 'Advanced React course',
              },
              {
                locale: 'en',
                name: 'React Training',
                institution: 'Tech Academy',
                description: 'Advanced React course',
              },
            ],
          },
        },
        include: {
          translations: {
            orderBy: { locale: 'asc' },
          },
        },
      });
    });

    it('updates course translations', async () => {
      const dto = {
        translations: [
          {
            locale: 'en',
            name: 'Advanced React Training',
          },
        ],
      };

      prisma.candidateCourse.findFirst.mockResolvedValue({
        id: recordId,
      });

      prisma.candidateCourse.update.mockResolvedValue({
        id: recordId,
        candidateId,
        translations: dto.translations,
      });

      await service.updateCourse(userId, recordId, dto);

      expect(prisma.candidateCourse.findFirst).toHaveBeenCalledWith({
        where: {
          id: recordId,
          candidateId,
        },
        select: { id: true },
      });

      expect(prisma.candidateCourse.update).toHaveBeenCalledWith({
        where: { id: recordId },
        data: {
          translations: {
            deleteMany: {},
            create: [
              {
                locale: 'en',
                name: 'Advanced React Training',
                institution: undefined,
                description: undefined,
              },
            ],
          },
        },
        include: {
          translations: {
            orderBy: { locale: 'asc' },
          },
        },
      });
    });

    it('rejects updates to courses not owned by the candidate', async () => {
      prisma.candidateCourse.findFirst.mockResolvedValue(null);

      await expect(
        service.updateCourse(userId, recordId, {
          translations: [
            {
              locale: 'nl',
              name: 'Updated course',
            },
          ],
        }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.candidateCourse.update).not.toHaveBeenCalled();
    });

    it('deletes a course owned by the candidate', async () => {
      prisma.candidateCourse.findFirst.mockResolvedValue({
        id: recordId,
      });

      prisma.candidateCourse.delete.mockResolvedValue({
        id: recordId,
      });

      const result = await service.removeCourse(userId, recordId);

      expect(prisma.candidateCourse.findFirst).toHaveBeenCalledWith({
        where: {
          id: recordId,
          candidateId,
        },
        select: { id: true },
      });

      expect(prisma.candidateCourse.delete).toHaveBeenCalledWith({
        where: { id: recordId },
      });

      expect(result).toEqual({
        message: 'Course deleted successfully',
      });
    });

    it('rejects deleting courses not owned by the candidate', async () => {
      prisma.candidateCourse.findFirst.mockResolvedValue(null);

      await expect(service.removeCourse(userId, recordId)).rejects.toThrow(
        NotFoundException,
      );

      expect(prisma.candidateCourse.delete).not.toHaveBeenCalled();
    });
  });
});
