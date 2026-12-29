import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';

import { Roles } from '../../auth/decorators/roles.decorator';
import { DemoReadOnlyGuard } from '../../auth/guards/demo-read-only.guard';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { JwtStrategy } from '../../auth/strategies/jwt.strategy';
import { UserRole } from '../../../generated/prisma/enums';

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

import { ProfessionalProfileService } from './professional-profile.service';

type UserFromJwt = Awaited<ReturnType<JwtStrategy['validate']>>;

interface AuthRequest extends Request {
  user: UserFromJwt;
}

@Controller('candidates/me')
@ApiTags('CandidateProfessionalProfile')
@ApiBearerAuth('access-token')
@Roles(UserRole.CANDIDATE)
@UseGuards(JwtAuthGuard, RolesGuard, DemoReadOnlyGuard)
export class ProfessionalProfileController {
  constructor(
    private readonly professionalProfileService: ProfessionalProfileService,
  ) {}

  // Complete professional profile

  @Get('professional-profile')
  getProfessionalProfile(@Req() req: AuthRequest) {
    return this.professionalProfileService.getProfessionalProfile(req.user.id);
  }

  // Work experiences

  @Get('work-experiences')
  findWorkExperiences(@Req() req: AuthRequest) {
    return this.professionalProfileService.findWorkExperiences(req.user.id);
  }

  @Post('work-experiences')
  createWorkExperience(
    @Req() req: AuthRequest,
    @Body() dto: CreateWorkExperienceDto,
  ) {
    return this.professionalProfileService.createWorkExperience(
      req.user.id,
      dto,
    );
  }

  @Patch('work-experiences/:id')
  updateWorkExperience(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() dto: UpdateWorkExperienceDto,
  ) {
    return this.professionalProfileService.updateWorkExperience(
      req.user.id,
      id,
      dto,
    );
  }

  @Delete('work-experiences/:id')
  removeWorkExperience(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.professionalProfileService.removeWorkExperience(
      req.user.id,
      id,
    );
  }

  // Education

  @Get('educations')
  findEducations(@Req() req: AuthRequest) {
    return this.professionalProfileService.findEducations(req.user.id);
  }

  @Post('educations')
  createEducation(@Req() req: AuthRequest, @Body() dto: CreateEducationDto) {
    return this.professionalProfileService.createEducation(req.user.id, dto);
  }

  @Patch('educations/:id')
  updateEducation(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() dto: UpdateEducationDto,
  ) {
    return this.professionalProfileService.updateEducation(
      req.user.id,
      id,
      dto,
    );
  }

  @Delete('educations/:id')
  removeEducation(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.professionalProfileService.removeEducation(req.user.id, id);
  }

  // Certifications

  @Get('certifications')
  findCertifications(@Req() req: AuthRequest) {
    return this.professionalProfileService.findCertifications(req.user.id);
  }

  @Post('certifications')
  createCertification(
    @Req() req: AuthRequest,
    @Body() dto: CreateCertificationDto,
  ) {
    return this.professionalProfileService.createCertification(
      req.user.id,
      dto,
    );
  }

  @Patch('certifications/:id')
  updateCertification(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() dto: UpdateCertificationDto,
  ) {
    return this.professionalProfileService.updateCertification(
      req.user.id,
      id,
      dto,
    );
  }

  @Delete('certifications/:id')
  removeCertification(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.professionalProfileService.removeCertification(req.user.id, id);
  }

  // Languages

  @Get('languages')
  findLanguages(@Req() req: AuthRequest) {
    return this.professionalProfileService.findLanguages(req.user.id);
  }

  @Post('languages')
  createLanguage(@Req() req: AuthRequest, @Body() dto: CreateLanguageDto) {
    return this.professionalProfileService.createLanguage(req.user.id, dto);
  }

  @Patch('languages/:id')
  updateLanguage(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() dto: UpdateLanguageDto,
  ) {
    return this.professionalProfileService.updateLanguage(req.user.id, id, dto);
  }

  @Delete('languages/:id')
  removeLanguage(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.professionalProfileService.removeLanguage(req.user.id, id);
  }

  // ---------------------------------------------------------------------------
  // Candidate profile translations
  // ---------------------------------------------------------------------------

  @Get('profile-translations')
  findProfileTranslations(@Req() req: AuthRequest) {
    return this.professionalProfileService.findProfileTranslations(req.user.id);
  }

  @Put('profile-translations/:locale')
  upsertProfileTranslation(
    @Req() req: AuthRequest,
    @Param('locale') locale: string,
    @Body() dto: UpsertProfileTranslationDto,
  ) {
    if (dto.locale !== locale) {
      throw new BadRequestException(
        'The locale in the URL must match the locale in the request body',
      );
    }

    return this.professionalProfileService.upsertProfileTranslation(
      req.user.id,
      dto,
    );
  }

  @Delete('profile-translations/:locale')
  removeProfileTranslation(
    @Req() req: AuthRequest,
    @Param('locale') locale: string,
  ) {
    return this.professionalProfileService.removeProfileTranslation(
      req.user.id,
      locale,
    );
  }

  // ---------------------------------------------------------------------------
  // Courses
  // ---------------------------------------------------------------------------

  @Get('courses')
  findCourses(@Req() req: AuthRequest) {
    return this.professionalProfileService.findCourses(req.user.id);
  }

  @Post('courses')
  createCourse(@Req() req: AuthRequest, @Body() dto: CreateCourseDto) {
    return this.professionalProfileService.createCourse(req.user.id, dto);
  }

  @Patch('courses/:id')
  updateCourse(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() dto: UpdateCourseDto,
  ) {
    return this.professionalProfileService.updateCourse(req.user.id, id, dto);
  }

  @Delete('courses/:id')
  removeCourse(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.professionalProfileService.removeCourse(req.user.id, id);
  }
}
