import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { User, UserBase, UserProfile } from '@matchit/shared-core';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Request } from 'express';
import { UserRole } from '../../generated/prisma/enums';
import { Roles } from '../auth/decorators/roles.decorator';
import { DemoReadOnlyGuard } from '../auth/guards/demo-read-only.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtStrategy } from '../auth/strategies/jwt.strategy';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

type AuthenticatedRequest = Request & {
  user: Awaited<ReturnType<JwtStrategy['validate']>>;
};

@Controller('users')
@ApiBearerAuth('access-token')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  private toUserResponse(user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: User['role'];
    status: User['status'];
    createdAt: Date;
    updatedAt: Date;
  }): User {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      status: user.status,
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
    };
  }

  private toUserProfile(user: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    role: User['role'];
    status: User['status'];
    isDemo: boolean;
    createdAt: Date;
    updatedAt: Date;
  }): UserProfile {
    return {
      ...this.toUserResponse(user),
      isDemo: user.isDemo,
    };
  }

  @UseGuards(JwtAuthGuard, DemoReadOnlyGuard)
  @Get('me')
  async getMe(@Req() req: AuthenticatedRequest): Promise<UserProfile> {
    const user = await this.usersService.getMe(req.user.id);
    return this.toUserProfile(user);
  }

  @UseGuards(JwtAuthGuard, DemoReadOnlyGuard)
  @Patch('me')
  async updateMe(
    @Body() dto: UpdateUserDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<User> {
    const user = await this.usersService.update(
      req.user.id,
      dto,
      req.user.id,
      req.user.role,
    );

    return this.toUserResponse(user);
  }

  @Roles(UserRole.ADMIN)
  @UseGuards(JwtAuthGuard, RolesGuard, DemoReadOnlyGuard)
  @Post()
  async create(@Body() dto: CreateUserDto): Promise<User> {
    const user = await this.usersService.create(dto);
    return this.toUserResponse(user);
  }

  @Roles(UserRole.ADMIN)
  @UseGuards(JwtAuthGuard, RolesGuard, DemoReadOnlyGuard)
  @Get()
  async findAll(): Promise<User[]> {
    const users = await this.usersService.findAll();
    return users.map((user) => this.toUserResponse(user));
  }

  @Roles(UserRole.ADMIN)
  @UseGuards(JwtAuthGuard, RolesGuard, DemoReadOnlyGuard)
  @Patch(':id/deactivate')
  async deactivate(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<User> {
    const user = await this.usersService.deactivate(
      id,
      req.user.id,
      req.user.role,
    );

    return this.toUserResponse(user);
  }

  @Roles(UserRole.ADMIN)
  @UseGuards(JwtAuthGuard, RolesGuard, DemoReadOnlyGuard)
  @Patch(':id/reactivate')
  async reactivate(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<User> {
    const user = await this.usersService.reactivate(
      id,
      req.user.id,
      req.user.role,
    );

    return this.toUserResponse(user);
  }

  @UseGuards(JwtAuthGuard, DemoReadOnlyGuard)
  @Get(':id')
  async findOne(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<User> {
    const user = await this.usersService.findOne(
      id,
      req.user.id,
      req.user.role,
    );

    return this.toUserResponse(user);
  }

  @UseGuards(JwtAuthGuard, DemoReadOnlyGuard)
  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
    @Req() req: AuthenticatedRequest,
  ): Promise<User> {
    const user = await this.usersService.update(
      id,
      dto,
      req.user.id,
      req.user.role,
    );

    return this.toUserResponse(user);
  }

  @Roles(UserRole.ADMIN)
  @UseGuards(JwtAuthGuard, RolesGuard, DemoReadOnlyGuard)
  @Delete(':id')
  async remove(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
  ): Promise<UserBase> {
    return this.usersService.remove(id, req.user.id, req.user.role);
  }
}
