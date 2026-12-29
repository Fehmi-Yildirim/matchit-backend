import { Module } from '@nestjs/common';
import { CloudinaryModule } from '../../cloudinary/cloudinary.module';
import { CvBuilderController } from './cv-builder.controller';
import { CvBuilderService } from './cv-builder.service';
import { CvPdfService } from './cv-pdf.service';

@Module({
  imports: [CloudinaryModule],
  controllers: [CvBuilderController],
  providers: [CvBuilderService, CvPdfService],
  exports: [CvBuilderService],
})
export class CvBuilderModule {}
