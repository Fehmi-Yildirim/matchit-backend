import type {
  ForgotPasswordResponse,
  ResetPasswordResponse,
} from '@matchit/shared-core';
import {
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'crypto';
import * as argon2 from 'argon2';

import { PrismaService } from '../database/prisma.service';
import { EmailService } from '../email/email.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto, PublicRegistrationRole } from './dto/register.dto';
import { DemoLoginDto } from './dto/demo-login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';

const PASSWORD_RESET_RESPONSE =
  'If an account exists for this email address, a password reset link has been sent.';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new ConflictException('Unable to create account');
    }

    const passwordHash = await argon2.hash(dto.password);

    const user = await this.prisma.$transaction(async (tx) => {
      const createdUser = await tx.user.create({
        data: {
          email,
          passwordHash,
          firstName: dto.firstName.trim(),
          lastName: dto.lastName.trim(),
          role: dto.role,
          status: 'PENDING',
        },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          role: true,
          status: true,
          createdAt: true,
        },
      });

      if (dto.role === PublicRegistrationRole.CANDIDATE) {
        await tx.candidate.create({
          data: { userId: createdUser.id },
        });
      } else if (dto.role === PublicRegistrationRole.RECRUITER) {
        await tx.recruiter.create({
          data: { userId: createdUser.id },
        });
      }

      return createdUser;
    });

    return {
      user,
      message:
        'Registration successful. Your account is awaiting administrator approval.',
    };
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordValid = await argon2.verify(user.passwordHash, dto.password);

    if (!passwordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is not active');
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        status: user.status,
        isDemo: user.isDemo,
      },
      accessToken: await this.signToken(
        user.id,
        user.email,
        user.firstName,
        user.lastName,
        user.role,
      ),
    };
  }

  async forgotPassword(
    dto: ForgotPasswordDto,
  ): Promise<ForgotPasswordResponse> {
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
      },
    });

    if (!user) {
      return { message: PASSWORD_RESET_RESPONSE };
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = this.hashResetToken(rawToken);

    const ttlMinutes = this.configService.getOrThrow<number>(
      'PASSWORD_RESET_TOKEN_TTL_MINUTES',
    );

    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    const resetToken = await this.prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: {
          userId: user.id,
          usedAt: null,
        },
        data: {
          usedAt: new Date(),
        },
      });

      return tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
      });
    });

    try {
      const resetUrl =
        this.configService.getOrThrow<string>('PASSWORD_RESET_URL');

      const link = new URL(resetUrl);
      link.searchParams.set('token', rawToken);

      await this.emailService.send({
        to: user.email,
        subject: 'Reset your MatchIT password',
        html: `
          <p>We received a request to reset your password.</p>
          <p>
            <a href="${link.toString()}">Reset your password</a>
          </p>
          <p>This link expires in ${ttlMinutes} minutes.</p>
          <p>If you did not request this, you can ignore this email.</p>
        `,
        text: [
          'We received a request to reset your password.',
          `Reset your password: ${link.toString()}`,
          `This link expires in ${ttlMinutes} minutes.`,
          'If you did not request this, you can ignore this email.',
        ].join('\n\n'),
      });
    } catch (error) {
      await this.prisma.passwordResetToken.deleteMany({
        where: { id: resetToken.id },
      });

      this.logger.error(
        'Password reset email could not be sent.',
        error instanceof Error ? error.stack : undefined,
      );
    }

    return { message: PASSWORD_RESET_RESPONSE };
  }

  async resetPassword(dto: ResetPasswordDto): Promise<ResetPasswordResponse> {
    const tokenHash = this.hashResetToken(dto.token);
    const now = new Date();

    const token = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        usedAt: true,
      },
    });

    if (!token || token.usedAt || token.expiresAt <= now) {
      throw new UnauthorizedException('Invalid or expired reset token');
    }

    const passwordHash = await argon2.hash(dto.newPassword);

    await this.prisma.$transaction(async (tx) => {
      const result = await tx.passwordResetToken.updateMany({
        where: {
          id: token.id,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: {
          usedAt: now,
        },
      });

      if (result.count !== 1) {
        throw new UnauthorizedException('Invalid or expired reset token');
      }

      await tx.user.update({
        where: { id: token.userId },
        data: { passwordHash },
      });

      await tx.passwordResetToken.updateMany({
        where: {
          userId: token.userId,
          id: { not: token.id },
          usedAt: null,
        },
        data: {
          usedAt: now,
        },
      });
    });

    return {
      message: 'Your password has been reset successfully.',
    };
  }

  private hashResetToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private signToken(
    userId: string,
    email: string,
    firstName: string,
    lastName: string,
    role: string,
  ): Promise<string> {
    return this.jwtService.signAsync({
      sub: userId,
      email,
      firstName,
      lastName,
      role,
    });
  }

  async demoLogin(dto: DemoLoginDto) {
    const emailKey =
      dto.role === 'CANDIDATE'
        ? 'DEMO_CANDIDATE_EMAIL'
        : 'DEMO_RECRUITER_EMAIL';

    const email = this.configService.get<string>(emailKey);

    if (!email) {
      throw new ServiceUnavailableException(
        'Demo access is currently unavailable',
      );
    }

    const user = await this.prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });

    if (
      !user ||
      user.isDemo !== true ||
      user.status !== 'ACTIVE' ||
      user.role !== dto.role
    ) {
      throw new UnauthorizedException('Demo access is currently unavailable');
    }

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        status: user.status,
        isDemo: user.isDemo,
      },
      accessToken: await this.signToken(
        user.id,
        user.email,
        user.firstName,
        user.lastName,
        user.role,
      ),
    };
  }
}
