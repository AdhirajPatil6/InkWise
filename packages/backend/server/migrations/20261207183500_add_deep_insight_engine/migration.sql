-- CreateTable
CREATE TABLE "deep_insight_units" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "canvas_id" VARCHAR NOT NULL,
    "source_doc_id" VARCHAR NOT NULL,
    "block_id" VARCHAR NOT NULL,
    "flavour" VARCHAR NOT NULL,
    "unit_type" VARCHAR NOT NULL,
    "original_text" TEXT NOT NULL,
    "content_hash" VARCHAR NOT NULL,
    "position_index" INTEGER NOT NULL DEFAULT 0,
    "source_created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "entities" JSONB NOT NULL DEFAULT '[]',
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "embedding" vector(1024),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "deep_insight_units_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deep_insight_entities" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "normalized_name" VARCHAR NOT NULL,
    "display_name" VARCHAR NOT NULL,
    "entity_type" VARCHAR NOT NULL DEFAULT 'concept',
    "unit_ids" JSONB NOT NULL DEFAULT '[]',
    "doc_ids" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "deep_insight_entities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deep_insight_edges" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "source_unit_id" VARCHAR NOT NULL,
    "target_unit_id" VARCHAR NOT NULL,
    "relationship_type" VARCHAR NOT NULL,
    "explanation" TEXT NOT NULL,
    "evidence_excerpt" TEXT NOT NULL DEFAULT '',
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "cross_domain" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deep_insight_edges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deep_insight_jobs" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "canvas_id" VARCHAR,
    "mode" VARCHAR NOT NULL,
    "status" VARCHAR NOT NULL DEFAULT 'queued',
    "progress_pct" INTEGER NOT NULL DEFAULT 0,
    "stage_message" VARCHAR NOT NULL DEFAULT 'Queued for analysis',
    "error" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "deep_insight_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deep_insight_discoveries" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "job_id" VARCHAR NOT NULL,
    "canvas_id" VARCHAR,
    "mode" VARCHAR NOT NULL,
    "category" VARCHAR NOT NULL,
    "title" VARCHAR NOT NULL,
    "summary" TEXT NOT NULL,
    "discovery_body" JSONB NOT NULL DEFAULT '{}',
    "fingerprint_hash" VARCHAR NOT NULL,
    "novelty_score" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "confidence_score" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "speculation_level" VARCHAR NOT NULL DEFAULT 'reasoned_deduction',
    "verification_status" VARCHAR NOT NULL DEFAULT 'verified',
    "verification_report" JSONB NOT NULL DEFAULT '{}',
    "dismissed" BOOLEAN NOT NULL DEFAULT false,
    "saved_to_doc_id" VARCHAR,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deep_insight_discoveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "deep_insight_units_workspace_id_user_id_canvas_id_idx" ON "deep_insight_units"("workspace_id", "user_id", "canvas_id");

-- CreateIndex
CREATE INDEX "deep_insight_units_workspace_id_user_id_content_hash_idx" ON "deep_insight_units"("workspace_id", "user_id", "content_hash");

-- CreateIndex
CREATE INDEX "deep_insight_units_workspace_id_user_id_unit_type_idx" ON "deep_insight_units"("workspace_id", "user_id", "unit_type");

-- CreateIndex
CREATE UNIQUE INDEX "deep_insight_units_workspace_id_user_id_source_doc_id_block_key" ON "deep_insight_units"("workspace_id", "user_id", "source_doc_id", "block_id", "content_hash", "unit_type", "position_index");

-- CreateIndex
CREATE UNIQUE INDEX "deep_insight_entities_workspace_id_normalized_name_key" ON "deep_insight_entities"("workspace_id", "normalized_name");

-- CreateIndex
CREATE INDEX "deep_insight_edges_workspace_id_relationship_type_idx" ON "deep_insight_edges"("workspace_id", "relationship_type");

-- CreateIndex
CREATE UNIQUE INDEX "deep_insight_edges_workspace_id_source_unit_id_target_unit__key" ON "deep_insight_edges"("workspace_id", "source_unit_id", "target_unit_id", "relationship_type");

-- CreateIndex
CREATE INDEX "deep_insight_jobs_workspace_id_user_id_created_at_idx" ON "deep_insight_jobs"("workspace_id", "user_id", "created_at");

-- CreateIndex
CREATE INDEX "deep_insight_discoveries_workspace_id_user_id_mode_dismisse_idx" ON "deep_insight_discoveries"("workspace_id", "user_id", "mode", "dismissed");

-- CreateIndex
CREATE INDEX "deep_insight_discoveries_workspace_id_user_id_fingerprint_h_idx" ON "deep_insight_discoveries"("workspace_id", "user_id", "fingerprint_hash");

-- AddForeignKey
ALTER TABLE "deep_insight_units" ADD CONSTRAINT "deep_insight_units_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deep_insight_units" ADD CONSTRAINT "deep_insight_units_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deep_insight_entities" ADD CONSTRAINT "deep_insight_entities_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deep_insight_edges" ADD CONSTRAINT "deep_insight_edges_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deep_insight_edges" ADD CONSTRAINT "deep_insight_edges_source_unit_id_fkey" FOREIGN KEY ("source_unit_id") REFERENCES "deep_insight_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deep_insight_edges" ADD CONSTRAINT "deep_insight_edges_target_unit_id_fkey" FOREIGN KEY ("target_unit_id") REFERENCES "deep_insight_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deep_insight_jobs" ADD CONSTRAINT "deep_insight_jobs_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deep_insight_jobs" ADD CONSTRAINT "deep_insight_jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deep_insight_discoveries" ADD CONSTRAINT "deep_insight_discoveries_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deep_insight_discoveries" ADD CONSTRAINT "deep_insight_discoveries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deep_insight_discoveries" ADD CONSTRAINT "deep_insight_discoveries_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "deep_insight_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
