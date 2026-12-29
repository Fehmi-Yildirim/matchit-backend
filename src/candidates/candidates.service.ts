import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { execFile } from 'node:child_process';
import { createReadStream } from 'node:fs';
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { basename, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { inspect, promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';

import { PrismaService } from '../database/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { CreateCandidateDto } from './dto/create-candidate.dto';
import { UpdateCandidateDto } from './dto/update-candidate.dto';
import { UploadedCandidateCv } from './uploaded-cv.interface';
import { UploadedCandidatePhoto } from './uploaded-photo.interface';

const execFileAsync = promisify(execFile);
const PDF_MIME_TYPE = 'application/pdf';

@Injectable()
export class CandidatesService {
  private readonly logger = new Logger(CandidatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settingsService: SettingsService,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  async getMe(userId: string) {
    const candidate = await this.prisma.candidate.findUnique({
      where: {
        userId,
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
        cvOriginalName: true,
        cvMimeType: true,
        cvSize: true,
        cvExpiresAt: true,
        cvRetentionConsent: true,
        photoPath: true,
        photoPublicId: true,
        cvConsentAt: true,
        createdAt: true,
        updatedAt: true,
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
      },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate profile not found');
    }

    const { photoPath, photoPublicId, ...profile } = candidate;

    return {
      ...profile,
      photoUrl: this.getPhotoUrl(photoPublicId, photoPath),
      cvUrl: this.getCvUrl(
        candidate.id,
        candidate.cvExpiresAt,
        Boolean(candidate.cvOriginalName),
      ),
    };
  }

  async create(userId: string, dto: CreateCandidateDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.role !== 'CANDIDATE') {
      throw new ForbiddenException(
        'Only candidates can create a candidate profile',
      );
    }

    const existingCandidate = await this.prisma.candidate.findUnique({
      where: { userId },
    });

    if (existingCandidate) {
      throw new ConflictException('Candidate profile already exists');
    }

    this.validateWorkingHours(dto.minimumHoursPerWeek, dto.maximumHoursPerWeek);

    return this.prisma.candidate.create({
      data: {
        userId,
        headline: dto.headline,
        summary: dto.summary,
        location: dto.location,
        salaryMin: dto.salaryMin,
        salaryMax: dto.salaryMax,
        currency: dto.currency,
        availabilityDate: dto.availabilityDate
          ? new Date(dto.availabilityDate)
          : undefined,
        remotePreference: dto.remotePreference,

        // Personal information
        phoneNumber: dto.phoneNumber,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : undefined,
        address: dto.address,
        postalCode: dto.postalCode,
        city: dto.city,
        country: dto.country,
        gender: dto.gender,

        // Employment preferences
        employmentSituation: dto.employmentSituation,
        minimumHoursPerWeek: dto.minimumHoursPerWeek,
        maximumHoursPerWeek: dto.maximumHoursPerWeek,
        workingHoursType: dto.workingHoursType,
        availableForWork: dto.availableForWork,

        // Additional information
        drivingLicenseCategories: dto.drivingLicenseCategories,
      },
    });
  }
  async updateMe(userId: string, dto: UpdateCandidateDto) {
    const candidate = await this.prisma.candidate.findUnique({
      where: { userId },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate profile not found');
    }

    const minimumHours =
      dto.minimumHoursPerWeek === undefined
        ? candidate.minimumHoursPerWeek
        : dto.minimumHoursPerWeek;

    const maximumHours =
      dto.maximumHoursPerWeek === undefined
        ? candidate.maximumHoursPerWeek
        : dto.maximumHoursPerWeek;

    this.validateWorkingHours(minimumHours, maximumHours);

    return this.prisma.candidate.update({
      where: { userId },
      data: {
        headline: dto.headline,
        summary: dto.summary,
        location: dto.location,
        salaryMin: dto.salaryMin,
        salaryMax: dto.salaryMax,
        currency: dto.currency,
        availabilityDate:
          dto.availabilityDate === undefined
            ? undefined
            : dto.availabilityDate === null
              ? null
              : new Date(dto.availabilityDate),
        remotePreference: dto.remotePreference,

        // Personal information
        phoneNumber: dto.phoneNumber,
        dateOfBirth:
          dto.dateOfBirth === undefined
            ? undefined
            : dto.dateOfBirth === null
              ? null
              : new Date(dto.dateOfBirth),
        address: dto.address,
        postalCode: dto.postalCode,
        city: dto.city,
        country: dto.country,
        gender: dto.gender,

        // Employment preferences
        employmentSituation: dto.employmentSituation,
        minimumHoursPerWeek: dto.minimumHoursPerWeek,
        maximumHoursPerWeek: dto.maximumHoursPerWeek,
        workingHoursType: dto.workingHoursType,
        availableForWork: dto.availableForWork,

        // Additional information
        drivingLicenseCategories: dto.drivingLicenseCategories,
      },
    });
  }

  async uploadCv(userId: string, file: UploadedCandidateCv) {
    const candidate = await this.prisma.candidate.findUnique({
      where: {
        userId,
      },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate profile not found');
    }

    const converted = await this.convertCvToPdf(file);
    const storedName = converted
      ? this.withPdfExtension(file.originalname)
      : file.originalname;
    const storedBuffer = converted ?? file.buffer;
    const storedMimeType = converted ? PDF_MIME_TYPE : file.mimetype;
    const uploadDirectory = this.getUploadDirectory();

    await mkdir(uploadDirectory, {
      recursive: true,
    });

    const cvPath = join(
      'cvs',
      `${randomUUID()}${this.getFileExtension(storedName)}`,
    );

    await writeFile(join(this.getStorageRoot(), cvPath), storedBuffer, {
      flag: 'wx',
    });

    const cvRetentionDays = await this.settingsService.getCvRetentionDays();

    const cvExpiresAt = new Date(
      Date.now() + cvRetentionDays * 24 * 60 * 60 * 1000,
    );

    const cvConsentAt = new Date();

    try {
      const updatedCandidate = await this.prisma.candidate.update({
        where: {
          id: candidate.id,
        },
        data: {
          cvPath,
          cvOriginalName: file.originalname,
          cvMimeType: storedMimeType,
          cvSize: storedBuffer.length,
          cvExpiresAt,
          cvRetentionConsent: true,
          cvConsentAt,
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

      if (candidate.cvPath && candidate.cvPath !== cvPath) {
        await unlink(join(this.getStorageRoot(), candidate.cvPath)).catch(
          () => undefined,
        );
      }

      return {
        ...updatedCandidate,
        cvUrl: this.getCvUrl(
          updatedCandidate.id,
          updatedCandidate.cvExpiresAt,
          Boolean(updatedCandidate.cvOriginalName),
        ),
      };
    } catch (error) {
      await unlink(join(this.getStorageRoot(), cvPath)).catch(() => undefined);

      throw error;
    }
  }

  async getCv(userId: string): Promise<{
    stream: Readable;
    mimeType: string;
    originalName: string;
  }> {
    const candidate = await this.prisma.candidate.findUnique({
      where: {
        userId,
      },
      select: {
        id: true,
        cvPath: true,
        cvMimeType: true,
        cvOriginalName: true,
        cvExpiresAt: true,
      },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate profile not found');
    }

    if (
      !candidate.cvPath ||
      !candidate.cvMimeType ||
      !candidate.cvOriginalName
    ) {
      throw new NotFoundException('CV not found');
    }

    if (candidate.cvExpiresAt && candidate.cvExpiresAt <= new Date()) {
      throw new NotFoundException('CV not found');
    }

    const storageRoot = this.getStorageRoot();
    const filePath = resolve(storageRoot, candidate.cvPath);

    if (!filePath.startsWith(`${storageRoot}${sep}`)) {
      throw new InternalServerErrorException('Invalid CV storage reference');
    }

    return {
      stream: createReadStream(filePath),
      mimeType: candidate.cvMimeType,
      originalName:
        candidate.cvMimeType === PDF_MIME_TYPE
          ? this.withPdfExtension(basename(candidate.cvOriginalName))
          : basename(candidate.cvOriginalName),
    };
  }

  async deleteCv(userId: string) {
    const candidate = await this.prisma.candidate.findUnique({
      where: {
        userId,
      },
      select: {
        id: true,
        cvPath: true,
      },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate profile not found');
    }

    if (!candidate.cvPath) {
      throw new NotFoundException('CV not found');
    }

    await this.prisma.candidate.update({
      where: {
        id: candidate.id,
      },
      data: {
        cvPath: null,
        cvOriginalName: null,
        cvMimeType: null,
        cvSize: null,
        cvExpiresAt: null,
        cvRetentionConsent: false,
        cvConsentAt: null,
      },
    });

    await unlink(join(this.getStorageRoot(), candidate.cvPath)).catch(
      () => undefined,
    );

    return {
      message: 'CV deleted successfully',
    };
  }

  async uploadPhoto(userId: string, file: UploadedCandidatePhoto) {
    const candidate = await this.prisma.candidate.findUnique({
      where: {
        userId,
      },
      select: {
        id: true,
        photoPath: true,
        photoPublicId: true,
      },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate profile not found');
    }

    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException('Photo must be JPEG, PNG, or WebP');
    }

    const uploadedPhoto = await this.cloudinaryService.uploadPhoto(
      file.buffer,
      candidate.id,
    );

    let updatedCandidate: {
      photoPublicId: string | null;
      photoPath: string | null;
    };

    try {
      updatedCandidate = await this.prisma.candidate.update({
        where: {
          id: candidate.id,
        },
        data: {
          photoPublicId: uploadedPhoto.publicId,
          photoPath: null,
        },
        select: {
          photoPublicId: true,
          photoPath: true,
        },
      });
    } catch (error) {
      await this.cloudinaryService
        .deletePhoto(uploadedPhoto.publicId)
        .catch((cleanupError: unknown) => {
          this.logger.error(
            'Failed to clean up an uploaded Cloudinary photo after a database error',
            cleanupError instanceof Error
              ? cleanupError.stack
              : inspect(cleanupError),
          );
        });

      throw error;
    }

    if (candidate.photoPublicId) {
      await this.cloudinaryService
        .deletePhoto(candidate.photoPublicId)
        .catch((error: unknown) => {
          this.logger.error(
            'Failed to delete the previous Cloudinary profile photo',
            error instanceof Error ? error.stack : inspect(error),
          );
        });
    }

    if (candidate.photoPath) {
      await unlink(join(this.getStorageRoot(), candidate.photoPath)).catch(
        () => undefined,
      );
    }

    return {
      message: 'Profile photo uploaded successfully',
      photoUrl: this.getPhotoUrl(
        updatedCandidate.photoPublicId,
        updatedCandidate.photoPath,
      ),
    };
  }

  async getPhoto(userId: string): Promise<{
    stream: Readable;
    mimeType: string;
  }> {
    const candidate = await this.prisma.candidate.findUnique({
      where: {
        userId,
      },
      select: {
        photoPath: true,
        photoPublicId: true,
      },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate profile not found');
    }

    if (candidate.photoPublicId) {
      const photo = await this.cloudinaryService.getPhoto(
        candidate.photoPublicId,
      );

      return {
        stream: photo.stream,
        mimeType: photo.mimeType,
      };
    }

    if (!candidate.photoPath) {
      throw new NotFoundException('Profile photo not found');
    }

    const storageRoot = this.getStorageRoot();
    const filePath = resolve(storageRoot, candidate.photoPath);

    if (!filePath.startsWith(`${storageRoot}${sep}`)) {
      throw new InternalServerErrorException(
        'Invalid profile photo storage reference',
      );
    }

    const extension = this.getFileExtension(candidate.photoPath);

    const mimeTypeByExtension: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
    };

    const mimeType = mimeTypeByExtension[extension];

    if (!mimeType) {
      throw new InternalServerErrorException('Invalid profile photo file type');
    }

    return {
      stream: createReadStream(filePath),
      mimeType,
    };
  }

  async deletePhoto(userId: string) {
    const candidate = await this.prisma.candidate.findUnique({
      where: {
        userId,
      },
      select: {
        id: true,
        photoPath: true,
        photoPublicId: true,
      },
    });

    if (!candidate) {
      throw new NotFoundException('Candidate profile not found');
    }

    if (!candidate.photoPath && !candidate.photoPublicId) {
      throw new NotFoundException('Profile photo not found');
    }

    await this.prisma.candidate.update({
      where: {
        id: candidate.id,
      },
      data: {
        photoPath: null,
        photoPublicId: null,
      },
    });

    if (candidate.photoPublicId) {
      await this.cloudinaryService
        .deletePhoto(candidate.photoPublicId)
        .catch((error: unknown) => {
          this.logger.error(
            'Failed to delete the Cloudinary profile photo',
            error instanceof Error ? error.stack : inspect(error),
          );
        });
    }

    if (candidate.photoPath) {
      await unlink(join(this.getStorageRoot(), candidate.photoPath)).catch(
        () => undefined,
      );
    }

    return {
      message: 'Profile photo deleted successfully',
    };
  }

  private validateWorkingHours(
    minimumHours?: number | null,
    maximumHours?: number | null,
  ): void {
    if (
      minimumHours !== undefined &&
      minimumHours !== null &&
      maximumHours !== undefined &&
      maximumHours !== null &&
      minimumHours > maximumHours
    ) {
      throw new BadRequestException(
        'Minimum working hours cannot exceed maximum working hours',
      );
    }
  }

  private getPhotoUrl(
    photoPublicId: string | null,
    photoPath: string | null,
  ): string | null {
    if (!photoPublicId && !photoPath) {
      return null;
    }

    return '/api/v1/candidates/me/photo';
  }

  private getCvUrl(
    candidateId: string,
    cvExpiresAt: Date | null,
    hasCv: boolean,
  ): string | null {
    if (!hasCv) {
      return null;
    }

    if (cvExpiresAt && cvExpiresAt <= new Date()) {
      return null;
    }

    return '/api/v1/candidates/me/cv';
  }

  private getStorageRoot(): string {
    return resolve(process.env.CV_UPLOAD_DIR ?? join(process.cwd(), 'uploads'));
  }

  private getUploadDirectory(): string {
    return join(this.getStorageRoot(), 'cvs');
  }

  private getFileExtension(originalName: string): string {
    const extension = originalName.split('.').pop()?.toLowerCase();

    return extension ? `.${extension}` : '';
  }

  private async convertCvToPdf(
    file: UploadedCandidateCv,
  ): Promise<Buffer | null> {
    const extension = this.getFileExtension(file.originalname).toLowerCase();
    if (extension === '.pdf') return null;

    const workDirectory = await mkdtemp(join(tmpdir(), 'matchit-cv-'));
    const inputPath = join(workDirectory, `input${extension}`);
    const outputPath = join(workDirectory, 'input.pdf');

    try {
      await writeFile(inputPath, file.buffer, { flag: 'wx' });
      const executable = process.env.LIBREOFFICE_BIN || 'soffice';

      try {
        await execFileAsync(
          executable,
          [
            `-env:UserInstallation=${pathToFileURL(join(workDirectory, 'lo-profile')).href}`,
            '--headless',
            '--convert-to',
            'pdf',
            '--outdir',
            workDirectory,
            inputPath,
          ],
          { timeout: 30_000, maxBuffer: 1024 * 1024 },
        );
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          // LibreOffice is optional: preserve the original document if it is not installed.
          return null;
        }

        throw error;
      }

      const pdf = await readFile(outputPath);

      if (pdf.subarray(0, 5).toString() !== '%PDF-') {
        throw new Error('Converter did not produce a valid PDF');
      }

      if (pdf.length > 10 * 1024 * 1024) {
        throw new Error('Converted CV exceeds the maximum file size');
      }

      return pdf;
    } catch {
      throw new InternalServerErrorException(
        'Unable to convert the uploaded CV to PDF',
      );
    } finally {
      await rm(workDirectory, { recursive: true, force: true });
    }
  }

  private withPdfExtension(fileName: string): string {
    return `${fileName.replace(/\.[^.]+$/, '')}.pdf`;
  }
}
