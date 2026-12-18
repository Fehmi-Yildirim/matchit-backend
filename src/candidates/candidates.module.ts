import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module';
import { CandidateSkillsModule } from './skills/candidate-skills.module';
import { CandidatesController } from './candidates.controller';
import { CandidatesService } from './candidates.service';
import { ProfessionalProfileModule } from './professional-profile/professional-profile.module';
import { CvBuilderModule } from './cv-builder/cv-builder.module';

@Module({
  imports: [
    CandidateSkillsModule,
    ProfessionalProfileModule,
    SettingsModule,
    CvBuilderModule,
  ],
  controllers: [CandidatesController],
  providers: [CandidatesService],
})
export class CandidatesModule {}
