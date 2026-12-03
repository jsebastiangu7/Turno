-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMINISTRADOR', 'EMPRESA', 'PERSONA');

-- CreateEnum
CREATE TYPE "DocumentIdType" AS ENUM ('CC', 'CE', 'PPT', 'PASAPORTE', 'TI', 'NIT');

-- CreateEnum
CREATE TYPE "ValidationStatus" AS ENUM ('PENDIENTE_DOCUMENTACION', 'EN_REVISION', 'VALIDADO', 'RECHAZADO', 'SUSPENDIDO');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO');

-- CreateEnum
CREATE TYPE "DocumentAppliesTo" AS ENUM ('PERSONA', 'EMPRESA');

-- CreateEnum
CREATE TYPE "ShiftStatus" AS ENUM ('BORRADOR', 'PUBLICADO', 'ABIERTO', 'CUPO_COMPLETO', 'EN_CURSO', 'EXTENSION_SOLICITADA', 'FINALIZADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "PaymentType" AS ENUM ('FIJO', 'NEGOCIABLE');

-- CreateEnum
CREATE TYPE "RateUnit" AS ENUM ('POR_TURNO', 'POR_HORA');

-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('CONFIRMADA', 'EN_CURSO', 'FINALIZADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "ApplicationType" AS ENUM ('ACEPTACION_DIRECTA', 'CONTRAOFERTA');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('PENDIENTE', 'ACEPTADA', 'RECHAZADA', 'RETIRADA');

-- CreateEnum
CREATE TYPE "CounterOfferStatus" AS ENUM ('PENDIENTE', 'ACEPTADA', 'RECHAZADA', 'RETIRADA', 'SIN_CUPO');

-- CreateEnum
CREATE TYPE "RatingDirection" AS ENUM ('EMPRESA_A_PERSONA', 'PERSONA_A_EMPRESA');

-- CreateEnum
CREATE TYPE "CommentStatus" AS ENUM ('PENDIENTE_MODERACION', 'APROBADO', 'RECHAZADO');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "family_id" UUID NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "replaced_by" UUID,
    "ip" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sectors" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sectors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "benefits" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "benefits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_types" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "applies_to" "DocumentAppliesTo" NOT NULL,
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "allowed_mime" TEXT[] DEFAULT ARRAY['application/pdf', 'image/jpeg', 'image/png']::TEXT[],
    "max_size_bytes" INTEGER NOT NULL DEFAULT 10485760,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_configuration" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "description" TEXT,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_configuration_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "person_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "first_name" TEXT NOT NULL,
    "last_name" TEXT NOT NULL,
    "document_type" "DocumentIdType" NOT NULL,
    "document_number" TEXT NOT NULL,
    "birth_date" DATE NOT NULL,
    "phone" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "photo_key" TEXT,
    "occupation" TEXT,
    "experience" TEXT,
    "skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "availability" JSONB NOT NULL DEFAULT '{}',
    "validation_status" "ValidationStatus" NOT NULL DEFAULT 'PENDIENTE_DOCUMENTACION',
    "location_consent" BOOLEAN NOT NULL DEFAULT false,
    "location" geography(Point,4326),
    "location_updated_at" TIMESTAMP(3),
    "rating_avg" DECIMAL(3,2) NOT NULL DEFAULT 0,
    "rating_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "person_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "person_sectors" (
    "person_id" UUID NOT NULL,
    "sector_id" UUID NOT NULL,

    CONSTRAINT "person_sectors_pkey" PRIMARY KEY ("person_id","sector_id")
);

-- CreateTable
CREATE TABLE "companies" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "legal_name" TEXT NOT NULL,
    "trade_name" TEXT NOT NULL,
    "nit" TEXT NOT NULL,
    "verification_digit" VARCHAR(1) NOT NULL,
    "company_type" TEXT NOT NULL,
    "economic_activity" TEXT NOT NULL,
    "sector_id" UUID NOT NULL,
    "address" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "corporate_email" TEXT NOT NULL,
    "website" TEXT,
    "contact_name" TEXT NOT NULL,
    "contact_phone" TEXT NOT NULL,
    "contact_email" TEXT,
    "validation_status" "ValidationStatus" NOT NULL DEFAULT 'PENDIENTE_DOCUMENTACION',
    "location" geography(Point,4326),
    "rating_avg" DECIMAL(3,2) NOT NULL DEFAULT 0,
    "rating_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "legal_representatives" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "document_type" "DocumentIdType" NOT NULL,
    "document_number" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,

    CONSTRAINT "legal_representatives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "document_type_id" UUID NOT NULL,
    "storage_key" TEXT NOT NULL,
    "original_name" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "mime_type" TEXT NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "status" "DocumentStatus" NOT NULL DEFAULT 'PENDIENTE',
    "rejection_reason" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "reviewed_by_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_reviews" (
    "id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "reviewer_id" UUID NOT NULL,
    "decision" "DocumentStatus" NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shifts" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "sector_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "starts_at" TIMESTAMP(3) NOT NULL,
    "ends_at" TIMESTAMP(3) NOT NULL,
    "payment_type" "PaymentType" NOT NULL,
    "rate_unit" "RateUnit" NOT NULL DEFAULT 'POR_TURNO',
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'COP',
    "requirements" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "required_skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "min_age" INTEGER,
    "required_slots" INTEGER NOT NULL,
    "filled_slots" INTEGER NOT NULL DEFAULT 0,
    "status" "ShiftStatus" NOT NULL DEFAULT 'BORRADOR',
    "location_name" TEXT,
    "address" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "location" geography(Point,4326) NOT NULL,
    "published_at" TIMESTAMP(3),
    "filled_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shift_benefits" (
    "shift_id" UUID NOT NULL,
    "benefit_id" UUID NOT NULL,

    CONSTRAINT "shift_benefits_pkey" PRIMARY KEY ("shift_id","benefit_id")
);

-- CreateTable
CREATE TABLE "shift_applications" (
    "id" UUID NOT NULL,
    "shift_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "type" "ApplicationType" NOT NULL,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'PENDIENTE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shift_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shift_assignments" (
    "id" UUID NOT NULL,
    "shift_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "status" "AssignmentStatus" NOT NULL DEFAULT 'CONFIRMADA',
    "agreed_amount" DECIMAL(12,2) NOT NULL,
    "final_amount" DECIMAL(12,2),
    "distance_meters" INTEGER,
    "counter_offer_id" UUID,
    "accepted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "cancelled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shift_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "counter_offers" (
    "id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "shift_id" UUID NOT NULL,
    "person_id" UUID NOT NULL,
    "original_amount" DECIMAL(12,2) NOT NULL,
    "proposed_amount" DECIMAL(12,2) NOT NULL,
    "message" TEXT,
    "status" "CounterOfferStatus" NOT NULL DEFAULT 'PENDIENTE',
    "created_by_id" UUID NOT NULL,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "counter_offers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "counter_offer_events" (
    "id" UUID NOT NULL,
    "counter_offer_id" UUID NOT NULL,
    "status" "CounterOfferStatus" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "actor_id" UUID NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "counter_offer_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ratings" (
    "id" UUID NOT NULL,
    "assignment_id" UUID NOT NULL,
    "direction" "RatingDirection" NOT NULL,
    "rater_user_id" UUID NOT NULL,
    "ratee_user_id" UUID NOT NULL,
    "score" DECIMAL(2,1) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ratings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rating_comments" (
    "id" UUID NOT NULL,
    "rating_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "status" "CommentStatus" NOT NULL DEFAULT 'PENDIENTE_MODERACION',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rating_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comment_moderations" (
    "id" UUID NOT NULL,
    "comment_id" UUID NOT NULL,
    "moderator_id" UUID NOT NULL,
    "decision" "CommentStatus" NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comment_moderations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "data" JSONB,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT,
    "ip" TEXT,
    "user_agent" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_role_is_active_idx" ON "users"("role", "is_active");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE UNIQUE INDEX "sectors_name_key" ON "sectors"("name");

-- CreateIndex
CREATE UNIQUE INDEX "benefits_name_key" ON "benefits"("name");

-- CreateIndex
CREATE UNIQUE INDEX "document_types_code_key" ON "document_types"("code");

-- CreateIndex
CREATE UNIQUE INDEX "person_profiles_user_id_key" ON "person_profiles"("user_id");

-- CreateIndex
CREATE INDEX "person_profiles_validation_status_idx" ON "person_profiles"("validation_status");

-- CreateIndex
CREATE INDEX "person_profiles_location_idx" ON "person_profiles" USING GIST ("location");

-- CreateIndex
CREATE UNIQUE INDEX "person_profiles_document_type_document_number_key" ON "person_profiles"("document_type", "document_number");

-- CreateIndex
CREATE UNIQUE INDEX "companies_user_id_key" ON "companies"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "companies_nit_key" ON "companies"("nit");

-- CreateIndex
CREATE INDEX "companies_validation_status_idx" ON "companies"("validation_status");

-- CreateIndex
CREATE INDEX "companies_sector_id_idx" ON "companies"("sector_id");

-- CreateIndex
CREATE INDEX "companies_location_idx" ON "companies" USING GIST ("location");

-- CreateIndex
CREATE UNIQUE INDEX "legal_representatives_company_id_key" ON "legal_representatives"("company_id");

-- CreateIndex
CREATE UNIQUE INDEX "documents_storage_key_key" ON "documents"("storage_key");

-- CreateIndex
CREATE INDEX "documents_status_is_current_idx" ON "documents"("status", "is_current");

-- CreateIndex
CREATE INDEX "documents_owner_id_is_current_idx" ON "documents"("owner_id", "is_current");

-- CreateIndex
CREATE UNIQUE INDEX "documents_owner_id_document_type_id_version_key" ON "documents"("owner_id", "document_type_id", "version");

-- CreateIndex
CREATE INDEX "document_reviews_document_id_idx" ON "document_reviews"("document_id");

-- CreateIndex
CREATE INDEX "shifts_status_starts_at_idx" ON "shifts"("status", "starts_at");

-- CreateIndex
CREATE INDEX "shifts_company_id_status_idx" ON "shifts"("company_id", "status");

-- CreateIndex
CREATE INDEX "shifts_sector_id_idx" ON "shifts"("sector_id");

-- CreateIndex
CREATE INDEX "shifts_location_idx" ON "shifts" USING GIST ("location");

-- CreateIndex
CREATE INDEX "shift_applications_shift_id_status_idx" ON "shift_applications"("shift_id", "status");

-- CreateIndex
CREATE INDEX "shift_applications_person_id_idx" ON "shift_applications"("person_id");

-- CreateIndex
CREATE UNIQUE INDEX "shift_assignments_counter_offer_id_key" ON "shift_assignments"("counter_offer_id");

-- CreateIndex
CREATE INDEX "shift_assignments_person_id_status_idx" ON "shift_assignments"("person_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "shift_assignments_shift_id_person_id_key" ON "shift_assignments"("shift_id", "person_id");

-- CreateIndex
CREATE INDEX "counter_offers_shift_id_status_idx" ON "counter_offers"("shift_id", "status");

-- CreateIndex
CREATE INDEX "counter_offers_person_id_status_idx" ON "counter_offers"("person_id", "status");

-- CreateIndex
CREATE INDEX "counter_offer_events_counter_offer_id_idx" ON "counter_offer_events"("counter_offer_id");

-- CreateIndex
CREATE INDEX "ratings_ratee_user_id_idx" ON "ratings"("ratee_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "ratings_assignment_id_direction_key" ON "ratings"("assignment_id", "direction");

-- CreateIndex
CREATE UNIQUE INDEX "rating_comments_rating_id_key" ON "rating_comments"("rating_id");

-- CreateIndex
CREATE INDEX "rating_comments_status_idx" ON "rating_comments"("status");

-- CreateIndex
CREATE INDEX "comment_moderations_comment_id_idx" ON "comment_moderations"("comment_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE INDEX "audit_logs_entity_entity_id_idx" ON "audit_logs"("entity", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_idx" ON "audit_logs"("user_id");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_profiles" ADD CONSTRAINT "person_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_sectors" ADD CONSTRAINT "person_sectors_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_sectors" ADD CONSTRAINT "person_sectors_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "sectors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "legal_representatives" ADD CONSTRAINT "legal_representatives_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_document_type_id_fkey" FOREIGN KEY ("document_type_id") REFERENCES "document_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_reviews" ADD CONSTRAINT "document_reviews_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_reviews" ADD CONSTRAINT "document_reviews_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shifts" ADD CONSTRAINT "shifts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shifts" ADD CONSTRAINT "shifts_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_benefits" ADD CONSTRAINT "shift_benefits_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "shifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_benefits" ADD CONSTRAINT "shift_benefits_benefit_id_fkey" FOREIGN KEY ("benefit_id") REFERENCES "benefits"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_applications" ADD CONSTRAINT "shift_applications_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "shifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_applications" ADD CONSTRAINT "shift_applications_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_assignments" ADD CONSTRAINT "shift_assignments_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "shifts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_assignments" ADD CONSTRAINT "shift_assignments_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_assignments" ADD CONSTRAINT "shift_assignments_counter_offer_id_fkey" FOREIGN KEY ("counter_offer_id") REFERENCES "counter_offers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "counter_offers" ADD CONSTRAINT "counter_offers_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "shift_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "counter_offers" ADD CONSTRAINT "counter_offers_shift_id_fkey" FOREIGN KEY ("shift_id") REFERENCES "shifts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "counter_offers" ADD CONSTRAINT "counter_offers_person_id_fkey" FOREIGN KEY ("person_id") REFERENCES "person_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "counter_offer_events" ADD CONSTRAINT "counter_offer_events_counter_offer_id_fkey" FOREIGN KEY ("counter_offer_id") REFERENCES "counter_offers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "shift_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rating_comments" ADD CONSTRAINT "rating_comments_rating_id_fkey" FOREIGN KEY ("rating_id") REFERENCES "ratings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment_moderations" ADD CONSTRAINT "comment_moderations_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "rating_comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ───────── Reglas de negocio garantizadas por la base de datos ─────────
-- Nunca se pueden superar los cupos (defensa adicional a la actualización atómica)
ALTER TABLE "shifts" ADD CONSTRAINT "shifts_slots_check"
  CHECK ("required_slots" >= 1 AND "filled_slots" >= 0 AND "filled_slots" <= "required_slots");
ALTER TABLE "shifts" ADD CONSTRAINT "shifts_time_check" CHECK ("ends_at" > "starts_at");
ALTER TABLE "shifts" ADD CONSTRAINT "shifts_amount_check" CHECK ("amount" >= 0);
ALTER TABLE "counter_offers" ADD CONSTRAINT "counter_offers_amount_check" CHECK ("proposed_amount" > 0);
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_score_check" CHECK ("score" >= 1.0 AND "score" <= 5.0);
ALTER TABLE "ratings" ADD CONSTRAINT "ratings_no_self_check" CHECK ("rater_user_id" <> "ratee_user_id");
ALTER TABLE "documents" ADD CONSTRAINT "documents_size_check" CHECK ("size_bytes" > 0);
-- Un solo documento vigente por usuario y tipo
CREATE UNIQUE INDEX "documents_one_current_idx" ON "documents" ("owner_id", "document_type_id") WHERE "is_current";
-- Una sola contraoferta pendiente por persona y turno
CREATE UNIQUE INDEX "counter_offers_one_pending_idx" ON "counter_offers" ("shift_id", "person_id") WHERE "status" = 'PENDIENTE';
