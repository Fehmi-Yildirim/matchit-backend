import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { PrismaService } from '../database/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { CandidatesService } from './candidates.service';
import { UploadedCandidatePhoto } from './uploaded-photo.interface';

describe('CandidatesService', () => {
  let service: CandidatesService;
  let storageRoot: string;
  let originalStorageRoot: string | undefined;

  const prismaMock = {
    user: {
      findUnique: jest.fn(),
    },
    candidate: {
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  const settingsMock = {
    getCvRetentionDays: jest.fn(),
  };

  const cloudinaryMock = {
    uploadPhoto: jest.fn(),
    getPhoto: jest.fn(),
    deletePhoto: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    cloudinaryMock.deletePhoto.mockResolvedValue(undefined);

    originalStorageRoot = process.env.CV_UPLOAD_DIR;
    storageRoot = await mkdtemp(join(tmpdir(), 'matchit-candidates-'));
    process.env.CV_UPLOAD_DIR = storageRoot;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CandidatesService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
        {
          provide: SettingsService,
          useValue: settingsMock,
        },
        {
          provide: CloudinaryService,
          useValue: cloudinaryMock,
        },
      ],
    }).compile();

    service = module.get<CandidatesService>(CandidatesService);
  });

  afterEach(async () => {
    await rm(storageRoot, { recursive: true, force: true });

    if (originalStorageRoot === undefined) {
      delete process.env.CV_UPLOAD_DIR;
    } else {
      process.env.CV_UPLOAD_DIR = originalStorageRoot;
    }
  });

  describe('getMe', () => {
    it('should return the candidate profile for the authenticated user', async () => {
      const candidate = {
        id: 'candidate-1',
        userId: 'user-1',
        headline: 'Full Stack Developer',
        summary: null,
        location: 'Rotterdam',
        salaryMin: null,
        salaryMax: null,
        currency: null,
        availabilityDate: null,
        remotePreference: null,
        photoPath: null,
        photoPublicId: null,
        cvOriginalName: null,
        cvMimeType: null,
        cvSize: null,
        cvExpiresAt: null,
        cvRetentionConsent: false,
        cvConsentAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      prismaMock.candidate.findUnique.mockResolvedValue(candidate);

      const result = await service.getMe('user-1');

      const expectedProfile = { ...candidate };
      delete expectedProfile.photoPath;
      delete expectedProfile.photoPublicId;

      expect(result).toMatchObject({
        ...expectedProfile,
        photoUrl: null,
        cvUrl: null,
      });
      expect(result).not.toHaveProperty('photoPath');
      expect(result).not.toHaveProperty('photoPublicId');

      expect(prismaMock.candidate.findUnique).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
        },
        select: {
          id: true,
          userId: true,
          headline: true,
          summary: true,
          location: true,
          salaryMin: true,
          salaryMax: true,
          currency: true,
          availabilityDate: true,
          remotePreference: true,
          phoneNumber: true,
          dateOfBirth: true,
          address: true,
          postalCode: true,
          city: true,
          country: true,
          gender: true,
          employmentSituation: true,
          minimumHoursPerWeek: true,
          maximumHoursPerWeek: true,
          workingHoursType: true,
          availableForWork: true,
          drivingLicenseCategories: true,
          photoPath: true,
          photoPublicId: true,
          cvOriginalName: true,
          cvMimeType: true,
          cvSize: true,
          cvExpiresAt: true,
          cvRetentionConsent: true,
          cvConsentAt: true,
          createdAt: true,
          updatedAt: true,
        },
      });
    });

    it('should return a photo URL when the candidate has a Cloudinary photo', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        userId: 'user-1',
        photoPath: null,
        photoPublicId: 'matchit/profile-photos/photo-123',
        cvOriginalName: null,
        cvExpiresAt: null,
      });

      const result = await service.getMe('user-1');

      expect(result.photoUrl).toBe('/api/v1/candidates/me/photo');
    });

    it('should throw NotFoundException when the profile does not exist', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue(null);

      await expect(service.getMe('user-1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    const dto = {
      headline: 'Full Stack Developer',
      location: 'Rotterdam',
    };

    it('should create a candidate profile for the authenticated user', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        role: 'CANDIDATE',
      });

      prismaMock.candidate.findUnique.mockResolvedValue(null);

      const candidate = {
        id: 'candidate-1',
        userId: 'user-1',
        ...dto,
      };

      prismaMock.candidate.create.mockResolvedValue(candidate);

      const result = await service.create('user-1', dto);

      expect(result).toEqual(candidate);

      expect(prismaMock.candidate.create).toHaveBeenCalledWith({
        data: {
          userId: 'user-1',
          headline: 'Full Stack Developer',
          summary: undefined,
          location: 'Rotterdam',
          salaryMin: undefined,
          salaryMax: undefined,
          currency: undefined,
          availabilityDate: undefined,
          remotePreference: undefined,
        },
      });
    });

    it('should reject a non-existing user', async () => {
      prismaMock.user.findUnique.mockResolvedValue(null);

      await expect(service.create('user-1', dto)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should reject users who are not candidates', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        role: 'RECRUITER',
      });

      await expect(service.create('user-1', dto)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should reject duplicate candidate profiles', async () => {
      prismaMock.user.findUnique.mockResolvedValue({
        id: 'user-1',
        role: 'CANDIDATE',
      });

      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        userId: 'user-1',
      });

      await expect(service.create('user-1', dto)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('updateMe', () => {
    it('should update the candidate profile belonging to the authenticated user', async () => {
      const existingCandidate = {
        id: 'candidate-1',
        userId: 'user-1',
      };

      const dto = {
        headline: 'Senior Full Stack Developer',
        location: 'Amsterdam',
      };

      const updatedCandidate = {
        ...existingCandidate,
        ...dto,
      };

      prismaMock.candidate.findUnique.mockResolvedValue(existingCandidate);
      prismaMock.candidate.update.mockResolvedValue(updatedCandidate);

      const result = await service.updateMe('user-1', dto);

      expect(result).toEqual(updatedCandidate);

      expect(prismaMock.candidate.findUnique).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
        },
      });

      expect(prismaMock.candidate.update).toHaveBeenCalledWith({
        where: {
          userId: 'user-1',
        },
        data: {
          headline: 'Senior Full Stack Developer',
          summary: undefined,
          location: 'Amsterdam',
          salaryMin: undefined,
          salaryMax: undefined,
          currency: undefined,
          availabilityDate: undefined,
          remotePreference: undefined,
        },
      });
    });

    it('should throw NotFoundException when the profile does not exist', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue(null);

      await expect(
        service.updateMe('user-1', {
          headline: 'New headline',
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('uploadPhoto', () => {
    const photo: UploadedCandidatePhoto = {
      originalname: 'profile.png',
      mimetype: 'image/png',
      buffer: Buffer.from('test-profile-photo'),
      size: 18,
    };

    const uploadedPublicId = 'matchit/profile-photos/candidate-1-123';

    it('should upload a profile photo to Cloudinary and save its public ID', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
        photoPublicId: null,
      });

      cloudinaryMock.uploadPhoto.mockResolvedValue({
        publicId: uploadedPublicId,
      });

      prismaMock.candidate.update.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
        photoPublicId: uploadedPublicId,
      });

      const result = await service.uploadPhoto('user-1', photo);

      expect(result).toEqual({
        message: 'Profile photo uploaded successfully',
        photoUrl: '/api/v1/candidates/me/photo',
      });

      expect(cloudinaryMock.uploadPhoto).toHaveBeenCalledWith(
        photo.buffer,
        'candidate-1',
      );

      expect(prismaMock.candidate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'candidate-1',
          },
          data: {
            photoPublicId: uploadedPublicId,
            photoPath: null,
          },
        }),
      );

      expect(cloudinaryMock.deletePhoto).not.toHaveBeenCalled();
    });

    it('should replace an existing Cloudinary profile photo', async () => {
      const oldPublicId = 'matchit/profile-photos/old-photo';

      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
        photoPublicId: oldPublicId,
      });

      cloudinaryMock.uploadPhoto.mockResolvedValue({
        publicId: uploadedPublicId,
      });

      prismaMock.candidate.update.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
        photoPublicId: uploadedPublicId,
      });

      await service.uploadPhoto('user-1', photo);

      expect(cloudinaryMock.uploadPhoto).toHaveBeenCalledWith(
        photo.buffer,
        'candidate-1',
      );
      expect(cloudinaryMock.deletePhoto).toHaveBeenCalledWith(oldPublicId);
    });

    it('should reject unsupported photo types', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
        photoPublicId: null,
      });

      await expect(
        service.uploadPhoto('user-1', {
          ...photo,
          mimetype: 'application/pdf',
        }),
      ).rejects.toThrow();

      expect(cloudinaryMock.uploadPhoto).not.toHaveBeenCalled();
      expect(prismaMock.candidate.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when the candidate does not exist', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue(null);

      await expect(service.uploadPhoto('user-1', photo)).rejects.toThrow(
        NotFoundException,
      );

      expect(cloudinaryMock.uploadPhoto).not.toHaveBeenCalled();
    });

    it('should delete the newly uploaded Cloudinary photo if the database update fails', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
        photoPublicId: null,
      });

      cloudinaryMock.uploadPhoto.mockResolvedValue({
        publicId: uploadedPublicId,
      });

      prismaMock.candidate.update.mockRejectedValue(
        new Error('Database error'),
      );

      await expect(service.uploadPhoto('user-1', photo)).rejects.toThrow(
        'Database error',
      );

      expect(cloudinaryMock.deletePhoto).toHaveBeenCalledWith(uploadedPublicId);
    });
  });

  describe('getPhoto', () => {
    it('should return the Cloudinary photo stream and MIME type', async () => {
      const publicId = 'matchit/profile-photos/profile-123';
      const photoContent = Buffer.from('test-photo-content');

      cloudinaryMock.getPhoto.mockResolvedValue({
        publicId,
        mimeType: 'image/jpeg',
        stream: Readable.from([photoContent]),
      });

      prismaMock.candidate.findUnique.mockResolvedValue({
        photoPath: null,
        photoPublicId: publicId,
      });

      const result = await service.getPhoto('user-1');

      expect(cloudinaryMock.getPhoto).toHaveBeenCalledWith(publicId);
      expect(result.mimeType).toBe('image/jpeg');

      const chunks: Buffer[] = [];

      for await (const chunk of result.stream) {
        chunks.push(
          typeof chunk === 'string'
            ? Buffer.from(chunk)
            : Buffer.from(chunk as Uint8Array),
        );
      }

      expect(Buffer.concat(chunks)).toEqual(photoContent);
    });

    it('should return a legacy local photo when no Cloudinary public ID exists', async () => {
      const photoPath = 'profile-photos/profile.jpg';
      const photoContent = Buffer.from('legacy-photo-content');

      await mkdir(join(storageRoot, 'profile-photos'), {
        recursive: true,
      });
      await writeFile(join(storageRoot, photoPath), photoContent);

      prismaMock.candidate.findUnique.mockResolvedValue({
        photoPath,
        photoPublicId: null,
      });

      const result = await service.getPhoto('user-1');

      expect(result.mimeType).toBe('image/jpeg');

      const chunks: Buffer[] = [];

      for await (const chunk of result.stream) {
        chunks.push(
          typeof chunk === 'string'
            ? Buffer.from(chunk)
            : Buffer.from(chunk as Uint8Array),
        );
      }

      expect(Buffer.concat(chunks)).toEqual(photoContent);
      expect(cloudinaryMock.getPhoto).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when the candidate does not exist', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue(null);

      await expect(service.getPhoto('user-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw NotFoundException when no profile photo exists', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue({
        photoPath: null,
        photoPublicId: null,
      });

      await expect(service.getPhoto('user-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('deletePhoto', () => {
    it('should delete the Cloudinary photo and clear its database reference', async () => {
      const publicId = 'matchit/profile-photos/profile-123';

      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
        photoPublicId: publicId,
      });

      prismaMock.candidate.update.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
        photoPublicId: null,
      });

      const result = await service.deletePhoto('user-1');

      expect(result).toEqual({
        message: 'Profile photo deleted successfully',
      });

      expect(prismaMock.candidate.update).toHaveBeenCalledWith({
        where: {
          id: 'candidate-1',
        },
        data: {
          photoPath: null,
          photoPublicId: null,
        },
      });

      expect(cloudinaryMock.deletePhoto).toHaveBeenCalledWith(publicId);
    });

    it('should delete a legacy local photo and clear its database reference', async () => {
      const photoPath = 'profile-photos/profile.png';
      const photoAbsolutePath = join(storageRoot, photoPath);

      await mkdir(join(storageRoot, 'profile-photos'), {
        recursive: true,
      });
      await writeFile(photoAbsolutePath, 'test-photo');

      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        photoPath,
        photoPublicId: null,
      });

      prismaMock.candidate.update.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
        photoPublicId: null,
      });

      const result = await service.deletePhoto('user-1');

      expect(result).toEqual({
        message: 'Profile photo deleted successfully',
      });

      expect(prismaMock.candidate.update).toHaveBeenCalledWith({
        where: {
          id: 'candidate-1',
        },
        data: {
          photoPath: null,
          photoPublicId: null,
        },
      });

      await expect(readFile(photoAbsolutePath)).rejects.toMatchObject({
        code: 'ENOENT',
      });

      expect(cloudinaryMock.deletePhoto).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when the candidate does not exist', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue(null);

      await expect(service.deletePhoto('user-1')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw NotFoundException when no profile photo exists', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
        photoPublicId: null,
      });

      await expect(service.deletePhoto('user-1')).rejects.toThrow(
        NotFoundException,
      );

      expect(prismaMock.candidate.update).not.toHaveBeenCalled();
      expect(cloudinaryMock.deletePhoto).not.toHaveBeenCalled();
    });
  });
});
