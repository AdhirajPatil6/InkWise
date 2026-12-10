import { Module } from '@nestjs/common';

import { PermissionModule } from '../../core/permission';
import { QuotaModule } from '../../core/quota';
import { StorageModule } from '../../core/storage';
import { WritingDnaCoreModule } from '../writing-dna';
import { LifePagesController } from './lifepages.controller';
import { DocumentExtractionService } from './services/document-extraction.service';
import { EventExtractionService } from './services/event-extraction.service';
import { JournalService } from './services/journal.service';
import { JournalCompanionService } from './services/journal-companion.service';
import { JournalGenerationService } from './services/journal-generation.service';
import { MediaMatchingService } from './services/media-matching.service';
import { MediaProcessingService } from './services/media-processing.service';
import { MemorySearchService } from './services/memory-search.service';
import { TimelineService } from './services/timeline.service';
import { VoiceTranscriptionService } from './services/voice-transcription.service';

@Module({
  imports: [PermissionModule, QuotaModule, StorageModule, WritingDnaCoreModule],
  providers: [
    DocumentExtractionService,
    VoiceTranscriptionService,
    MediaProcessingService,
    EventExtractionService,
    TimelineService,
    MediaMatchingService,
    JournalGenerationService,
    JournalCompanionService,
    MemorySearchService,
    JournalService,
  ],
  controllers: [LifePagesController],
  exports: [JournalService, MemorySearchService, MediaProcessingService],
})
export class LifePagesModule {}
