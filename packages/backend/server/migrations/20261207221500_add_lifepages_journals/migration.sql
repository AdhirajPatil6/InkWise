-- CreateTable
CREATE TABLE "journals" (
    "id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "title" VARCHAR NOT NULL DEFAULT 'Untitled Memory',
    "description" TEXT NOT NULL DEFAULT '',
    "journal_date" TIMESTAMPTZ(3),
    "end_date" TIMESTAMPTZ(3),
    "location" VARCHAR,
    "writing_style" VARCHAR NOT NULL DEFAULT 'personal_diary',
    "cover_media_id" VARCHAR,
    "chapter_title" VARCHAR,
    "tags" JSONB NOT NULL DEFAULT '[]',
    "generated_content" JSONB NOT NULL DEFAULT '{}',
    "original_input" TEXT NOT NULL DEFAULT '',
    "companion_notes" JSONB NOT NULL DEFAULT '[]',
    "status" VARCHAR NOT NULL DEFAULT 'draft',
    "processing_stage" VARCHAR,
    "error" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "journals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_events" (
    "id" VARCHAR NOT NULL,
    "journal_id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "title" VARCHAR NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "event_date" TIMESTAMPTZ(3),
    "time_label" VARCHAR,
    "location" VARCHAR,
    "people_mentioned" JSONB NOT NULL DEFAULT '[]',
    "uncertain_timing" BOOLEAN NOT NULL DEFAULT false,
    "event_order" INTEGER NOT NULL DEFAULT 0,
    "event_type" VARCHAR NOT NULL DEFAULT 'moment',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "journal_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_media" (
    "id" VARCHAR NOT NULL,
    "journal_id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "event_id" VARCHAR,
    "section_id" VARCHAR,
    "blob_key" VARCHAR NOT NULL,
    "file_url" VARCHAR NOT NULL,
    "mime_type" VARCHAR NOT NULL,
    "file_type" VARCHAR NOT NULL,
    "file_size" INTEGER NOT NULL DEFAULT 0,
    "original_filename" VARCHAR NOT NULL,
    "content_hash" VARCHAR NOT NULL,
    "is_duplicate_of" VARCHAR,
    "extracted_text" TEXT,
    "image_description" TEXT,
    "transcript" TEXT,
    "timestamp" TIMESTAMPTZ(3),
    "exif_metadata" JSONB NOT NULL DEFAULT '{}',
    "placement_mode" VARCHAR NOT NULL DEFAULT 'inline',
    "placement_confidence" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "placement_status" VARCHAR NOT NULL DEFAULT 'unassigned',
    "caption" VARCHAR,
    "position_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "journal_media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "journal_memories" (
    "id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "journal_id" VARCHAR NOT NULL,
    "memory_type" VARCHAR NOT NULL,
    "event_date" TIMESTAMPTZ(3),
    "location" VARCHAR,
    "content" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "embedding" vector(1024),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "journal_memories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "journals_user_id_workspace_id_updated_at_idx" ON "journals"("user_id", "workspace_id", "updated_at");

-- CreateIndex
CREATE INDEX "journals_user_id_journal_date_idx" ON "journals"("user_id", "journal_date");

-- CreateIndex
CREATE INDEX "journal_events_journal_id_event_order_idx" ON "journal_events"("journal_id", "event_order");

-- CreateIndex
CREATE INDEX "journal_events_user_id_event_date_idx" ON "journal_events"("user_id", "event_date");

-- CreateIndex
CREATE INDEX "journal_media_journal_id_section_id_position_order_idx" ON "journal_media"("journal_id", "section_id", "position_order");

-- CreateIndex
CREATE INDEX "journal_media_user_id_content_hash_idx" ON "journal_media"("user_id", "content_hash");

-- CreateIndex
CREATE INDEX "journal_memories_user_id_workspace_id_event_date_idx" ON "journal_memories"("user_id", "workspace_id", "event_date");

-- CreateIndex
CREATE INDEX "journal_memories_journal_id_idx" ON "journal_memories"("journal_id");

-- AddForeignKey
ALTER TABLE "journals" ADD CONSTRAINT "journals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journals" ADD CONSTRAINT "journals_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_events" ADD CONSTRAINT "journal_events_journal_id_fkey" FOREIGN KEY ("journal_id") REFERENCES "journals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_media" ADD CONSTRAINT "journal_media_journal_id_fkey" FOREIGN KEY ("journal_id") REFERENCES "journals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_media" ADD CONSTRAINT "journal_media_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "journal_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_memories" ADD CONSTRAINT "journal_memories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_memories" ADD CONSTRAINT "journal_memories_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_memories" ADD CONSTRAINT "journal_memories_journal_id_fkey" FOREIGN KEY ("journal_id") REFERENCES "journals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
