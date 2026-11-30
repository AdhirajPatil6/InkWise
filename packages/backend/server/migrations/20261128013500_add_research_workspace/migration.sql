-- CreateEnum
CREATE TYPE "ResearchProjectStatus" AS ENUM ('active', 'archived', 'completed');

-- CreateEnum
CREATE TYPE "ResearchReadingStatus" AS ENUM ('unread', 'reading', 'completed', 'important');

-- CreateEnum
CREATE TYPE "ResearchAnnotationType" AS ENUM ('highlight', 'comment', 'bookmark');

-- CreateEnum
CREATE TYPE "ResearchTemplateType" AS ENUM ('ieee_conference', 'ieee_journal', 'generic_academic', 'literature_review', 'research_proposal', 'thesis_chapter');

-- CreateEnum
CREATE TYPE "CitationStyleType" AS ENUM ('ieee', 'apa', 'mla', 'chicago');

-- CreateEnum
CREATE TYPE "ResearchTaskCategory" AS ENUM ('reading', 'literature_review', 'experimentation', 'data_collection', 'writing', 'editing', 'submission');

-- CreateEnum
CREATE TYPE "ResearchTaskStatus" AS ENUM ('todo', 'in_progress', 'review', 'done');

-- CreateEnum
CREATE TYPE "ResearchTaskPriority" AS ENUM ('low', 'medium', 'high', 'urgent');

-- CreateTable
CREATE TABLE "research_workspace_profiles" (
    "workspace_id" VARCHAR NOT NULL,
    "kind" VARCHAR NOT NULL DEFAULT 'research_lab',
    "settings" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "research_workspace_profiles_pkey" PRIMARY KEY ("workspace_id")
);

-- CreateTable
CREATE TABLE "research_projects" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "title" VARCHAR NOT NULL,
    "description" TEXT,
    "objectives" JSONB NOT NULL DEFAULT '[]',
    "research_questions" JSONB NOT NULL DEFAULT '[]',
    "timeline" JSONB NOT NULL DEFAULT '[]',
    "status" "ResearchProjectStatus" NOT NULL DEFAULT 'active',
    "created_by" VARCHAR,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "research_projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_papers" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "project_id" VARCHAR,
    "collection_name" VARCHAR,
    "title" VARCHAR NOT NULL,
    "abstract" TEXT,
    "authors" JSONB NOT NULL DEFAULT '[]',
    "publication_year" INTEGER,
    "doi" VARCHAR,
    "publication" VARCHAR,
    "publication_url" TEXT,
    "keywords" JSONB NOT NULL DEFAULT '[]',
    "tags" JSONB NOT NULL DEFAULT '[]',
    "pdf_blob_key" VARCHAR,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "personal_notes_doc_id" VARCHAR,
    "reading_status" "ResearchReadingStatus" NOT NULL DEFAULT 'unread',
    "is_favorite" BOOLEAN NOT NULL DEFAULT false,
    "extracted_text" TEXT,
    "ai_analysis" JSONB,
    "last_opened_at" TIMESTAMPTZ(3),
    "created_by" VARCHAR,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "research_papers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_paper_annotations" (
    "id" VARCHAR NOT NULL,
    "paper_id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "user_id" VARCHAR NOT NULL,
    "type" "ResearchAnnotationType" NOT NULL,
    "page_number" INTEGER NOT NULL,
    "rects" JSONB NOT NULL DEFAULT '[]',
    "selected_text" TEXT,
    "color" VARCHAR NOT NULL DEFAULT '#FDE68A',
    "comment_text" TEXT,
    "linked_note_doc_id" VARCHAR,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "research_paper_annotations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_references" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "project_id" VARCHAR,
    "paper_id" VARCHAR,
    "cite_key" VARCHAR NOT NULL,
    "title" VARCHAR NOT NULL,
    "authors" JSONB NOT NULL DEFAULT '[]',
    "doi" VARCHAR,
    "publication_year" INTEGER,
    "publication" VARCHAR,
    "citation_metadata" JSONB NOT NULL DEFAULT '{}',
    "citation_style" "CitationStyleType" NOT NULL DEFAULT 'ieee',
    "bibtex" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "research_references_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "literature_review_entries" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "project_id" VARCHAR NOT NULL,
    "paper_id" VARCHAR NOT NULL,
    "objective" TEXT,
    "methodology" TEXT,
    "findings" TEXT,
    "limitations" TEXT,
    "future_scope" TEXT,
    "user_notes" TEXT,
    "ai_extracted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "literature_review_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_documents" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "project_id" VARCHAR,
    "doc_id" VARCHAR NOT NULL,
    "title" VARCHAR NOT NULL,
    "template_type" "ResearchTemplateType" NOT NULL DEFAULT 'ieee_conference',
    "citation_style" "CitationStyleType" NOT NULL DEFAULT 'ieee',
    "structured_content" JSONB NOT NULL DEFAULT '{}',
    "created_by" VARCHAR,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "research_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_tasks" (
    "id" VARCHAR NOT NULL,
    "workspace_id" VARCHAR NOT NULL,
    "project_id" VARCHAR NOT NULL,
    "title" VARCHAR NOT NULL,
    "description" TEXT,
    "category" "ResearchTaskCategory" NOT NULL DEFAULT 'reading',
    "status" "ResearchTaskStatus" NOT NULL DEFAULT 'todo',
    "priority" "ResearchTaskPriority" NOT NULL DEFAULT 'medium',
    "milestone" VARCHAR,
    "due_date" TIMESTAMPTZ(3),
    "ai_suggested" BOOLEAN NOT NULL DEFAULT false,
    "created_by" VARCHAR,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "research_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "research_projects_workspace_id_status_updated_at_idx" ON "research_projects"("workspace_id", "status", "updated_at");

-- CreateIndex
CREATE INDEX "research_papers_workspace_id_project_id_idx" ON "research_papers"("workspace_id", "project_id");

-- CreateIndex
CREATE INDEX "research_papers_workspace_id_reading_status_idx" ON "research_papers"("workspace_id", "reading_status");

-- CreateIndex
CREATE INDEX "research_papers_workspace_id_publication_year_idx" ON "research_papers"("workspace_id", "publication_year");

-- CreateIndex
CREATE INDEX "research_papers_workspace_id_doi_idx" ON "research_papers"("workspace_id", "doi");

-- CreateIndex
CREATE INDEX "research_papers_workspace_id_last_opened_at_idx" ON "research_papers"("workspace_id", "last_opened_at");

-- CreateIndex
CREATE INDEX "research_paper_annotations_paper_id_page_number_idx" ON "research_paper_annotations"("paper_id", "page_number");

-- CreateIndex
CREATE INDEX "research_paper_annotations_workspace_id_user_id_idx" ON "research_paper_annotations"("workspace_id", "user_id");

-- CreateIndex
CREATE INDEX "research_references_workspace_id_project_id_idx" ON "research_references"("workspace_id", "project_id");

-- CreateIndex
CREATE INDEX "research_references_workspace_id_doi_idx" ON "research_references"("workspace_id", "doi");

-- CreateIndex
CREATE INDEX "research_references_workspace_id_cite_key_idx" ON "research_references"("workspace_id", "cite_key");

-- CreateIndex
CREATE INDEX "literature_review_entries_workspace_id_project_id_idx" ON "literature_review_entries"("workspace_id", "project_id");

-- CreateIndex
CREATE UNIQUE INDEX "literature_review_entries_project_id_paper_id_key" ON "literature_review_entries"("project_id", "paper_id");

-- CreateIndex
CREATE INDEX "research_documents_workspace_id_project_id_idx" ON "research_documents"("workspace_id", "project_id");

-- CreateIndex
CREATE UNIQUE INDEX "research_documents_workspace_id_doc_id_key" ON "research_documents"("workspace_id", "doc_id");

-- CreateIndex
CREATE INDEX "research_tasks_workspace_id_project_id_status_idx" ON "research_tasks"("workspace_id", "project_id", "status");

-- CreateIndex
CREATE INDEX "research_tasks_project_id_due_date_idx" ON "research_tasks"("project_id", "due_date");

-- AddForeignKey
ALTER TABLE "research_workspace_profiles" ADD CONSTRAINT "research_workspace_profiles_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_projects" ADD CONSTRAINT "research_projects_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_projects" ADD CONSTRAINT "research_projects_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_papers" ADD CONSTRAINT "research_papers_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_papers" ADD CONSTRAINT "research_papers_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "research_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_papers" ADD CONSTRAINT "research_papers_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_paper_annotations" ADD CONSTRAINT "research_paper_annotations_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "research_papers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_paper_annotations" ADD CONSTRAINT "research_paper_annotations_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_paper_annotations" ADD CONSTRAINT "research_paper_annotations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_references" ADD CONSTRAINT "research_references_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_references" ADD CONSTRAINT "research_references_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "research_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_references" ADD CONSTRAINT "research_references_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "research_papers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "literature_review_entries" ADD CONSTRAINT "literature_review_entries_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "literature_review_entries" ADD CONSTRAINT "literature_review_entries_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "research_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "literature_review_entries" ADD CONSTRAINT "literature_review_entries_paper_id_fkey" FOREIGN KEY ("paper_id") REFERENCES "research_papers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_documents" ADD CONSTRAINT "research_documents_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_documents" ADD CONSTRAINT "research_documents_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "research_projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_documents" ADD CONSTRAINT "research_documents_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_tasks" ADD CONSTRAINT "research_tasks_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_tasks" ADD CONSTRAINT "research_tasks_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "research_projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "research_tasks" ADD CONSTRAINT "research_tasks_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

