import { Module } from '@nestjs/common';

import { PermissionModule } from '../../core/permission';
import { WritingDnaConsistencyService } from './services/writing-dna-consistency.service';
import { WritingDnaLearningService } from './services/writing-dna-learning.service';
import { WritingDnaLinguisticsService } from './services/writing-dna-linguistics.service';
import { WritingDnaMiddlewareService } from './services/writing-dna-middleware.service';
import { WritingDnaProvenanceService } from './services/writing-dna-provenance.service';
import { WritingDnaController } from './writing-dna.controller';

@Module({
  imports: [PermissionModule],
  providers: [
    WritingDnaLinguisticsService,
    WritingDnaProvenanceService,
    WritingDnaConsistencyService,
    WritingDnaMiddlewareService,
    WritingDnaLearningService,
  ],
  exports: [
    WritingDnaLinguisticsService,
    WritingDnaProvenanceService,
    WritingDnaConsistencyService,
    WritingDnaMiddlewareService,
    WritingDnaLearningService,
  ],
})
export class WritingDnaCoreModule {}

@Module({
  imports: [WritingDnaCoreModule],
  controllers: [WritingDnaController],
  exports: [WritingDnaCoreModule],
})
export class WritingDnaModule {}
