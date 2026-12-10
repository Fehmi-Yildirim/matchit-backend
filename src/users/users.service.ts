import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as argon2 from 'argon2';
import { Prisma } from '../../generated/prisma/client';
import { UserRole, UserStatus } from '../../generated/prisma/enums';
import { PrismaService } from '../database/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { unlink } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  constructor(private readonly prisma: PrismaService) {}

  private async lockAdminChanges(tx: Prisma.TransactionClient) {
    await tx.$queryRaw`
      WITH lock_result AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(141009)
      )
      SELECT 1::int AS lock_acquired
      FROM lock_result
    `;
  }

  private getCvStorageRoot(): string {
    return resolve(process.env.CV_UPLOAD_DIR ?? join(process.cwd(), 'uploads'));
  }

  private async deleteCvFile(cvPath: string | null): Promise<void> {
    if (!cvPath) {
      return;
    }

    const storageRoot = this.getCvStorageRoot();
    const filePath = resolve(storageRoot, cvPath);

    // Prevent paths outside the configured CV storage directory.
    if (!filePath.startsWith(`${storageRoot}${sep}`)) {
      this.logger.error(
        `Refusing to delete CV because its storage path is invalid: ${cvPath}`,
      );
      return;
    }

    try {
      await unlink(filePath);
    } catch (error) {
      const code =
        error instanceof Error && 'code' in error
          ? (error as NodeJS.ErrnoException).code
          : undefined;

      if (code === 'ENOENT') {
        return;
      }

      this.logger.error(
        `Failed to delete CV file: ${cvPath}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        status: true,
        isDemo: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async create(dto: CreateUserDto) {
    const email = dto.email.trim().toLowerCase();

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new ConflictException('Unable to create user');
    }

    const passwordHash = await argon2.hash(dto.password);

    return this.prisma.user.create({
      data: {
        email,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        role: dto.role,
        status: dto.status,
      },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async findAll() {
    return this.prisma.user.findMany({
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(
    id: string,
    requestingUserId: string,
    requestingUserRole: UserRole,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const isAdmin = requestingUserRole === UserRole.ADMIN;
    const isOwner = requestingUserId === id;

    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'You do not have permission to access this user',
      );
    }

    return user;
  }

  async update(
    id: string,
    dto: UpdateUserDto,
    requestingUserId: string,
    requestingUserRole: UserRole,
  ) {
    await this.findOne(id, requestingUserId, requestingUserRole);

    if (id === requestingUserId && dto.role !== undefined) {
      throw new ForbiddenException(
        'Administrators cannot change their own role',
      );
    }

    if (id === requestingUserId && dto.status !== undefined) {
      throw new ForbiddenException(
        'Administrators cannot change their own status',
      );
    }

    const data: {
      email?: string;
      passwordHash?: string;
      firstName?: string;
      lastName?: string;
      role?: CreateUserDto['role'];
      status?: CreateUserDto['status'];
    } = {};

    if (dto.email !== undefined) {
      const email = dto.email.trim().toLowerCase();

      const existingUser = await this.prisma.user.findUnique({
        where: { email },
        select: { id: true },
      });

      if (existingUser && existingUser.id !== id) {
        throw new ConflictException('Unable to update user');
      }

      data.email = email;
    }

    if (dto.password !== undefined) {
      data.passwordHash = await argon2.hash(dto.password);
    }

    if (dto.firstName !== undefined) {
      data.firstName = dto.firstName.trim();
    }

    if (dto.lastName !== undefined) {
      data.lastName = dto.lastName.trim();
    }

    if (dto.role !== undefined) {
      if (requestingUserRole !== UserRole.ADMIN) {
        throw new ForbiddenException(
          'Only administrators can change user roles',
        );
      }

      data.role = dto.role;
    }

    if (dto.status !== undefined) {
      if (requestingUserRole !== UserRole.ADMIN) {
        throw new ForbiddenException(
          'Only administrators can change user status',
        );
      }

      data.status = dto.status;
    }

    const updateArgs = {
      where: { id },
      data,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    };

    if (dto.role !== undefined || dto.status !== undefined) {
      return this.prisma.$transaction(async (tx) => {
        await this.lockAdminChanges(tx);

        const currentUser = await tx.user.findUnique({
          where: { id },
          select: {
            role: true,
            status: true,
          },
        });

        if (!currentUser) {
          throw new NotFoundException('User not found');
        }

        const willLoseActiveAdminStatus =
          currentUser.role === UserRole.ADMIN &&
          currentUser.status === UserStatus.ACTIVE &&
          ((dto.role !== undefined && dto.role !== UserRole.ADMIN) ||
            (dto.status !== undefined && dto.status !== UserStatus.ACTIVE));

        if (willLoseActiveAdminStatus) {
          const activeAdminCount = await tx.user.count({
            where: {
              role: UserRole.ADMIN,
              status: UserStatus.ACTIVE,
            },
          });

          if (activeAdminCount <= 1) {
            throw new ForbiddenException(
              'The last active administrator cannot be deactivated or demoted',
            );
          }
        }

        return tx.user.update(updateArgs);
      });
    }

    return this.prisma.user.update(updateArgs);
  }

  async deactivate(
    id: string,
    requestingUserId: string,
    requestingUserRole: UserRole,
  ) {
    if (requestingUserRole !== UserRole.ADMIN) {
      throw new ForbiddenException('Only administrators can deactivate users');
    }

    if (id === requestingUserId) {
      throw new ForbiddenException(
        'Administrators cannot change their own status',
      );
    }

    return this.update(
      id,
      { status: UserStatus.INACTIVE },
      requestingUserId,
      requestingUserRole,
    );
  }

  async reactivate(
    id: string,
    requestingUserId: string,
    requestingUserRole: UserRole,
  ) {
    if (requestingUserRole !== UserRole.ADMIN) {
      throw new ForbiddenException('Only administrators can reactivate users');
    }

    if (id === requestingUserId) {
      throw new ForbiddenException(
        'Administrators cannot change their own status',
      );
    }

    return this.update(
      id,
      { status: UserStatus.ACTIVE },
      requestingUserId,
      requestingUserRole,
    );
  }

  async remove(
    id: string,
    requestingUserId: string,
    requestingUserRole: UserRole,
  ) {
    if (requestingUserRole !== UserRole.ADMIN) {
      throw new ForbiddenException('Only administrators can delete users');
    }

    const result = await this.prisma.$transaction(async (tx) => {
      await this.lockAdminChanges(tx);

      const currentUser = await tx.user.findUnique({
        where: { id },
        select: {
          id: true,
          role: true,
          status: true,
        },
      });

      if (!currentUser) {
        throw new NotFoundException('User not found');
      }

      if (
        currentUser.role === UserRole.ADMIN &&
        currentUser.status === UserStatus.ACTIVE
      ) {
        const activeAdminCount = await tx.user.count({
          where: {
            role: UserRole.ADMIN,
            status: UserStatus.ACTIVE,
          },
        });

        if (activeAdminCount <= 1) {
          throw new ForbiddenException(
            'The last active administrator cannot be permanently deleted',
          );
        }
      }

      const candidate = await tx.candidate.findUnique({
        where: { userId: id },
        select: {
          id: true,
          cvPath: true,
          _count: {
            select: {
              applications: true,
              matches: true,
            },
          },
        },
      });

      if (
        candidate &&
        (candidate._count.applications > 0 || candidate._count.matches > 0)
      ) {
        throw new ConflictException(
          'User cannot be deleted because the candidate has applications or matches',
        );
      }

      const recruiter = await tx.recruiter.findUnique({
        where: { userId: id },
        select: {
          id: true,
          _count: {
            select: {
              jobs: true,
            },
          },
        },
      });

      if (recruiter && recruiter._count.jobs > 0) {
        throw new ConflictException(
          'User cannot be deleted because the recruiter has jobs',
        );
      }

      const cvPath = candidate?.cvPath ?? null;

      if (candidate) {
        await tx.candidateSkill.deleteMany({
          where: {
            candidateId: candidate.id,
          },
        });

        await tx.candidate.delete({
          where: {
            id: candidate.id,
          },
        });
      }

      if (recruiter) {
        await tx.recruiter.delete({
          where: {
            id: recruiter.id,
          },
        });
      }

      const deletedUser = await tx.user.delete({
        where: { id },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
        },
      });

      return {
        deletedUser,
        cvPath,
      };
    });

    // Delete the physical CV file only after the database transaction commits.
    await this.deleteCvFile(result.cvPath);

    return result.deletedUser;
  }
}
