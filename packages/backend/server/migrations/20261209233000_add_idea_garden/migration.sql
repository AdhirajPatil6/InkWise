-- CreateTable
CREATE TABLE "idea_garden_states" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "doc_id" VARCHAR NOT NULL,
    "organization_mode" VARCHAR NOT NULL DEFAULT 'manual',
    "discovery_enabled" BOOLEAN NOT NULL DEFAULT false,
    "evolution_overlay_enabled" BOOLEAN NOT NULL DEFAULT false,
    "clusters" JSONB NOT NULL DEFAULT '[]',
    "evolution_chains" JSONB NOT NULL DEFAULT '[]',
    "excluded_node_ids" JSONB NOT NULL DEFAULT '[]',
    "locked_node_ids" JSONB NOT NULL DEFAULT '[]',
    "rejected_connection_keys" JSONB NOT NULL DEFAULT '[]',
    "manual_cluster_overrides" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "idea_garden_states_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idea_garden_node_embeddings" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "doc_id" VARCHAR NOT NULL,
    "node_id" VARCHAR NOT NULL,
    "node_kind" VARCHAR NOT NULL DEFAULT 'note',
    "content_hash" VARCHAR NOT NULL,
    "text_preview" TEXT NOT NULL DEFAULT '',
    "tags" JSONB NOT NULL DEFAULT '[]',
    "source_created_at" TIMESTAMPTZ(3),
    "embedding" vector(1024),
    "embedding_json" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "idea_garden_node_embeddings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idea_garden_suggestions" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "doc_id" VARCHAR NOT NULL,
    "category" VARCHAR NOT NULL,
    "suggestion_kind" VARCHAR NOT NULL,
    "source_node_id" VARCHAR,
    "target_node_id" VARCHAR,
    "related_node_ids" JSONB NOT NULL DEFAULT '[]',
    "title" VARCHAR NOT NULL DEFAULT '',
    "explanation" TEXT NOT NULL,
    "why_suggested" TEXT NOT NULL DEFAULT '',
    "strength" DOUBLE PRECISION NOT NULL DEFAULT 0.5,
    "tier" VARCHAR NOT NULL DEFAULT 'exploratory',
    "relationship_type" VARCHAR NOT NULL DEFAULT 'synergy',
    "is_cross_cluster" BOOLEAN NOT NULL DEFAULT true,
    "status" VARCHAR NOT NULL DEFAULT 'pending',
    "connector_element_id" VARCHAR,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "idea_garden_suggestions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idea_garden_organization_runs" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "doc_id" VARCHAR NOT NULL,
    "trigger" VARCHAR NOT NULL,
    "positions_before" JSONB NOT NULL DEFAULT '{}',
    "clusters_before" JSONB NOT NULL DEFAULT '[]',
    "undone" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idea_garden_organization_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idea_garden_states_workspace_id_doc_id_idx" ON "idea_garden_states"("workspace_id", "doc_id");

-- CreateIndex
CREATE UNIQUE INDEX "idea_garden_states_workspace_id_user_id_doc_id_key" ON "idea_garden_states"("workspace_id", "user_id", "doc_id");

-- CreateIndex
CREATE INDEX "idea_garden_node_embeddings_workspace_id_doc_id_content_hash_idx" ON "idea_garden_node_embeddings"("workspace_id", "doc_id", "content_hash");

-- CreateIndex
CREATE UNIQUE INDEX "idea_garden_node_embeddings_workspace_id_doc_id_node_id_key" ON "idea_garden_node_embeddings"("workspace_id", "doc_id", "node_id");

-- CreateIndex
CREATE INDEX "idea_garden_suggestions_workspace_id_user_id_doc_id_status_idx" ON "idea_garden_suggestions"("workspace_id", "user_id", "doc_id", "status");

-- CreateIndex
CREATE INDEX "idea_garden_organization_runs_workspace_id_user_id_doc_id_undone_created_at_idx" ON "idea_garden_organization_runs"("workspace_id", "user_id", "doc_id", "undone", "created_at");

-- AddForeignKey
ALTER TABLE "idea_garden_states" ADD CONSTRAINT "idea_garden_states_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idea_garden_states" ADD CONSTRAINT "idea_garden_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idea_garden_node_embeddings" ADD CONSTRAINT "idea_garden_node_embeddings_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idea_garden_suggestions" ADD CONSTRAINT "idea_garden_suggestions_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idea_garden_suggestions" ADD CONSTRAINT "idea_garden_suggestions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idea_garden_organization_runs" ADD CONSTRAINT "idea_garden_organization_runs_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idea_garden_organization_runs" ADD CONSTRAINT "idea_garden_organization_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
