-- Cierre de turno: cuenta de cobro firmada por la persona, medio de pago y confirmación
-- CreateEnum
CREATE TYPE "BillingStatus" AS ENUM ('PENDIENTE_FIRMA', 'FIRMADA', 'PAGO_INFORMADO', 'PAGO_CONFIRMADO', 'PAGO_NO_RECIBIDO');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('TRANSFERENCIA', 'EFECTIVO');

-- CreateTable
CREATE TABLE "billing_statements" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "assignment_id" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" "BillingStatus" NOT NULL DEFAULT 'PENDIENTE_FIRMA',
    "signature_key" TEXT,
    "document_key" TEXT,
    "signed_at" TIMESTAMP(3),
    "payment_method" "PaymentMethod",
    "payment_method_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "payment_confirmed_at" TIMESTAMP(3),
    "payment_disputed_at" TIMESTAMP(3),
    "dispute_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "billing_statements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "billing_statements_number_key" ON "billing_statements"("number");

-- CreateIndex
CREATE UNIQUE INDEX "billing_statements_assignment_id_key" ON "billing_statements"("assignment_id");

-- CreateIndex
CREATE INDEX "billing_statements_status_idx" ON "billing_statements"("status");

-- AddForeignKey
ALTER TABLE "billing_statements" ADD CONSTRAINT "billing_statements_assignment_id_fkey" FOREIGN KEY ("assignment_id") REFERENCES "shift_assignments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

