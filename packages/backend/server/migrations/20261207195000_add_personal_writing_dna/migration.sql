-- CreateTable
CREATE TABLE "writing_dna_preferences" (
    "id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "personalization_enabled" BOOLEAN NOT NULL DEFAULT true,
    "learning_enabled" BOOLEAN NOT NULL DEFAULT true,
    "consistency_check_enabled" BOOLEAN NOT NULL DEFAULT false,
    "manual_context_key" VARCHAR,
    "min_samples_threshold" INTEGER NOT NULL DEFAULT 3,
    "min_words_threshold" INTEGER NOT NULL DEFAULT 250,
    "feature_config" JSONB NOT NULL DEFAULT '{}',
    "excluded_doc_ids" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "writing_dna_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "writing_dna_profiles" (
    "id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "context_key" VARCHAR NOT NULL,
    "label" VARCHAR NOT NULL,
    "is_custom" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "sample_count" INTEGER NOT NULL DEFAULT 0,
    "word_count" INTEGER NOT NULL DEFAULT 0,
    "vocabulary_dna" JSONB NOT NULL DEFAULT '{}',
    "grammar_dna" JSONB NOT NULL DEFAULT '{}',
    "structure_dna" JSONB NOT NULL DEFAULT '{}',
    "tone_dna" JSONB NOT NULL DEFAULT '{}',
    "explanation_dna" JSONB NOT NULL DEFAULT '{}',
    "expression_dna" JSONB NOT NULL DEFAULT '{}',
    "manual_overrides" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "writing_dna_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "writing_dna_samples" (
    "id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR,
    "doc_id" VARCHAR,
    "context_key" VARCHAR NOT NULL,
    "source_type" VARCHAR NOT NULL,
    "content_hash" VARCHAR NOT NULL,
    "word_count" INTEGER NOT NULL DEFAULT 0,
    "excerpt" TEXT NOT NULL,
    "extracted_signals" JSONB NOT NULL DEFAULT '{}',
    "provenance_status" VARCHAR NOT NULL DEFAULT 'accepted',
    "included" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "writing_dna_samples_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "writing_dna_snapshots" (
    "id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "profile_id" VARCHAR NOT NULL,
    "context_key" VARCHAR NOT NULL,
    "version" INTEGER NOT NULL,
    "snapshot_data" JSONB NOT NULL DEFAULT '{}',
    "evolution_delta" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "writing_dna_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "writing_dna_generated_fingerprints" (
    "id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "doc_id" VARCHAR,
    "content_hash" VARCHAR NOT NULL,
    "source_feature" VARCHAR NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "writing_dna_generated_fingerprints_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "writing_dna_preferences_user_id_key" ON "writing_dna_preferences"("user_id");

-- CreateIndex
CREATE INDEX "writing_dna_profiles_user_id_updated_at_idx" ON "writing_dna_profiles"("user_id", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "writing_dna_profiles_user_id_context_key_key" ON "writing_dna_profiles"("user_id", "context_key");

-- CreateIndex
CREATE INDEX "writing_dna_samples_user_id_context_key_included_idx" ON "writing_dna_samples"("user_id", "context_key", "included");

-- CreateIndex
CREATE INDEX "writing_dna_samples_user_id_doc_id_idx" ON "writing_dna_samples"("user_id", "doc_id");

-- CreateIndex
CREATE UNIQUE INDEX "writing_dna_samples_user_id_content_hash_key" ON "writing_dna_samples"("user_id", "content_hash");

-- CreateIndex
CREATE INDEX "writing_dna_snapshots_user_id_context_key_version_idx" ON "writing_dna_snapshots"("user_id", "context_key", "version");

-- CreateIndex
CREATE INDEX "writing_dna_generated_fingerprints_user_id_expires_at_idx" ON "writing_dna_generated_fingerprints"("user_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "writing_dna_generated_fingerprints_user_id_content_hash_key" ON "writing_dna_generated_fingerprints"("user_id", "content_hash");

-- AddForeignKey
ALTER TABLE "writing_dna_preferences" ADD CONSTRAINT "writing_dna_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "writing_dna_profiles" ADD CONSTRAINT "writing_dna_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "writing_dna_samples" ADD CONSTRAINT "writing_dna_samples_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "writing_dna_snapshots" ADD CONSTRAINT "writing_dna_snapshots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "writing_dna_snapshots" ADD CONSTRAINT "writing_dna_snapshots_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "writing_dna_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "writing_dna_generated_fingerprints" ADD CONSTRAINT "writing_dna_generated_fingerprints_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
