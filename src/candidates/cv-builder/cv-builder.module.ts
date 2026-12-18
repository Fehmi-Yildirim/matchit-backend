import { Module } from '@nestjs/common';
import { CvBuilderController } from './cv-builder.controller';
import { CvBuilderService } from './cv-builder.service';
import { CvPdfService } from './cv-pdf.service';

@Module({
  controllers: [CvBuilderController],
  providers: [CvBuilderService, CvPdfService],
  exports: [CvBuilderService],
})
export class CvBuilderModule {}
