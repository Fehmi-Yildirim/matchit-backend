import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiProduces, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { UserRole } from '../../../generated/prisma/client';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';

import { CvBuilderService } from './cv-builder.service';
import { CvPdfService } from './cv-pdf.service';
import { GenerateCvDto } from './dto/generate-cv.dto';

interface AuthenticatedRequest extends Request {
  user: {
    id: string;
  };
}

@ApiTags('Candidate CV Builder')
@Controller('candidates/me/cv-builder')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.CANDIDATE)
export class CvBuilderController {
  constructor(
    private readonly cvBuilderService: CvBuilderService,
    private readonly cvPdfService: CvPdfService,
  ) {}

  @Get()
  async getBuilderData(@Req() req: AuthenticatedRequest) {
    return this.cvBuilderService.getBuilderData(req.user.id);
  }

  @Post('preview')
  async preview(
    @Req() req: AuthenticatedRequest,
    @Body() options: GenerateCvDto,
  ) {
    return this.cvBuilderService.getPreviewData(req.user.id, options);
  }

  @Post('generate')
  @ApiProduces('application/pdf')
  async generatePdf(
    @Req() req: AuthenticatedRequest,
    @Body() options: GenerateCvDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const profile = await this.cvBuilderService.getProfile(req.user.id);
    const pdf = await this.cvPdfService.generate(profile, options);

    const filename = `candidate-cv-${Date.now()}.pdf`;

    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': pdf.length,
    });

    return new StreamableFile(pdf);
  }
}
