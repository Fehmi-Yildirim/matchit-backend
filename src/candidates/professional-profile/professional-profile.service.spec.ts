import { ConflictException, NotFoundException } from '@nestjs/common';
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
      });

      expect(prisma.candidate.findUnique).toHaveBeenCalledWith({
        where: { userId },
        select: { id: true },
      });
    });

    it('throws when the candidate profile does not exist', async () => {
      prisma.candidate.findUnique.mockResolvedValue(null);

      await expect(service.getProfessionalProfile(userId)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('work experiences', () => {
    it('returns work experiences for the candidate', async () => {
      await service.findWorkExperiences(userId);

      expect(prisma.workExperience.findMany).toHaveBeenCalledWith({
        where: { candidateId },
        orderBy: { startDate: 'desc' },
      });
    });

    it('creates a work experience', async () => {
      const dto = {
        jobTitle: 'Software Engineer',
        companyName: 'MatchIT',
        startDate: '2024-01-01',
        isCurrent: true,
      };

      prisma.workExperience.create.mockResolvedValue({
        id: recordId,
        ...dto,
      });

      await service.createWorkExperience(userId, dto);

      expect(prisma.workExperience.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          candidateId,
          jobTitle: dto.jobTitle,
          companyName: dto.companyName,
          startDate: new Date(dto.startDate),
          isCurrent: true,
          endDate: null,
        }) as Record<string, unknown>,
      });
    });

    it('rejects an invalid date range', async () => {
      await expect(
        service.createWorkExperience(userId, {
          jobTitle: 'Developer',
          companyName: 'MatchIT',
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
          jobTitle: 'Updated title',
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
});
