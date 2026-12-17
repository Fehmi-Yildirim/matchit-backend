import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PrismaService } from '../database/prisma.service';
import { CandidatesService } from './candidates.service';
import { SettingsService } from '../settings/settings.service';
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

  beforeEach(async () => {
    jest.clearAllMocks();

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

      expect(result).toMatchObject({
        ...expectedProfile,
        photoUrl: null,
        cvUrl: null,
      });
      expect(result).not.toHaveProperty('photoPath');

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
          photoPath: true,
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

    it('should return a photo URL when the candidate has a profile photo', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        userId: 'user-1',
        photoPath: 'profile-photos/photo.jpg',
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

    it('should upload a profile photo and return its URL', async () => {
      let savedPath: string | null = null;
      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
      });

      prismaMock.candidate.update.mockImplementation(
        ({ data }: { data: { photoPath: string | null } }) => {
          savedPath = data.photoPath;
          return Promise.resolve({
            id: 'candidate-1',
            photoPath: savedPath,
          });
        },
      );

      const result = await service.uploadPhoto('user-1', photo);

      expect(result).toEqual({
        message: 'Profile photo uploaded successfully',
        photoUrl: '/api/v1/candidates/me/photo',
      });

      expect(prismaMock.candidate.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: 'candidate-1',
          },
        }),
      );

      if (savedPath === null) {
        throw new Error('Expected the photo path to be saved');
      }
      expect(savedPath.replace(/\\/g, '/')).toMatch(
        /^profile-photos\/[0-9a-f-]+\.png$/,
      );
      const savedFile = await readFile(join(storageRoot, savedPath));

      expect(savedFile).toEqual(photo.buffer);
    });

    it('should replace an existing profile photo', async () => {
      let savedPath: string | null = null;
      const oldPhotoPath = 'profile-photos/old-photo.jpg';
      const oldPhotoAbsolutePath = join(storageRoot, oldPhotoPath);

      await import('node:fs/promises').then(({ mkdir }) =>
        mkdir(join(storageRoot, 'profile-photos'), {
          recursive: true,
        }),
      );

      await writeFile(oldPhotoAbsolutePath, 'old-photo');

      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        photoPath: oldPhotoPath,
      });

      prismaMock.candidate.update.mockImplementation(
        ({ data }: { data: { photoPath: string | null } }) => {
          savedPath = data.photoPath;
          return Promise.resolve({
            id: 'candidate-1',
            photoPath: savedPath,
          });
        },
      );

      await service.uploadPhoto('user-1', photo);

      await expect(readFile(oldPhotoAbsolutePath)).rejects.toMatchObject({
        code: 'ENOENT',
      });
    });

    it('should reject unsupported photo types', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
      });

      await expect(
        service.uploadPhoto('user-1', {
          ...photo,
          mimetype: 'application/pdf',
        }),
      ).rejects.toThrow();

      expect(prismaMock.candidate.update).not.toHaveBeenCalled();
    });

    it('should throw NotFoundException when the candidate does not exist', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue(null);

      await expect(service.uploadPhoto('user-1', photo)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should remove the newly uploaded file if the database update fails', async () => {
      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
      });

      prismaMock.candidate.update.mockRejectedValue(
        new Error('Database error'),
      );

      await expect(service.uploadPhoto('user-1', photo)).rejects.toThrow(
        'Database error',
      );

      const photoDirectory = join(storageRoot, 'profile-photos');
      const { readdir } = await import('node:fs/promises');
      const files = await readdir(photoDirectory);

      expect(files).toHaveLength(0);
    });
  });

  describe('getPhoto', () => {
    it('should return the profile photo stream and MIME type', async () => {
      const photoPath = 'profile-photos/profile.jpg';
      const photoContent = Buffer.from('test-photo-content');

      await import('node:fs/promises').then(({ mkdir }) =>
        mkdir(join(storageRoot, 'profile-photos'), {
          recursive: true,
        }),
      );

      await writeFile(join(storageRoot, photoPath), photoContent);

      prismaMock.candidate.findUnique.mockResolvedValue({
        photoPath,
      });

      const result = await service.getPhoto('user-1');

      expect(result.mimeType).toBe('image/jpeg');
      expect(result.stream).toBeDefined();

      const chunks: Buffer[] = [];

      for await (const chunk of result.stream) {
        if (typeof chunk === 'string') {
          chunks.push(Buffer.from(chunk));
        } else {
          chunks.push(Buffer.from(chunk as Uint8Array));
        }
      }

      expect(Buffer.concat(chunks)).toEqual(photoContent);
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
      });

      await expect(service.getPhoto('user-1')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('deletePhoto', () => {
    it('should delete the profile photo and clear its database reference', async () => {
      const photoPath = 'profile-photos/profile.png';
      const photoAbsolutePath = join(storageRoot, photoPath);

      await import('node:fs/promises').then(({ mkdir }) =>
        mkdir(join(storageRoot, 'profile-photos'), {
          recursive: true,
        }),
      );

      await writeFile(photoAbsolutePath, 'test-photo');

      prismaMock.candidate.findUnique.mockResolvedValue({
        id: 'candidate-1',
        photoPath,
      });

      prismaMock.candidate.update.mockResolvedValue({
        id: 'candidate-1',
        photoPath: null,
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
        },
      });

      await expect(readFile(photoAbsolutePath)).rejects.toMatchObject({
        code: 'ENOENT',
      });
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
      });

      await expect(service.deletePhoto('user-1')).rejects.toThrow(
        NotFoundException,
      );

      expect(prismaMock.candidate.update).not.toHaveBeenCalled();
    });
  });
});
