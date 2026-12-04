-- Inicio/fin de turno (llegada y salida), aviso previo, dotación, alimentación y tallas/alergias en el perfil
-- CreateEnum
CREATE TYPE "UniformItem" AS ENUM ('CAMISA', 'PANTALON', 'GORRA', 'CALZADO', 'CHALECO');

-- AlterEnum
ALTER TYPE "AssignmentStatus" ADD VALUE 'NO_ASISTIO';

-- AlterTable
ALTER TABLE "person_profiles" ADD COLUMN     "dietary_notes" TEXT,
ADD COLUMN     "sizes" JSONB NOT NULL DEFAULT '{}';

-- AlterTable
ALTER TABLE "shift_assignments" ADD COLUMN     "check_in_meters" INTEGER,
ADD COLUMN     "check_out_meters" INTEGER,
ADD COLUMN     "finished_by" "Role",
ADD COLUMN     "reminder_sent_at" TIMESTAMP(3),
ADD COLUMN     "started_by" "Role";

-- AlterTable
ALTER TABLE "shifts" ADD COLUMN     "finished_at" TIMESTAMP(3),
ADD COLUMN     "food_details" TEXT,
ADD COLUMN     "reminder_sent_at" TIMESTAMP(3),
ADD COLUMN     "started_at" TIMESTAMP(3),
ADD COLUMN     "uniform_items" "UniformItem"[] DEFAULT ARRAY[]::"UniformItem"[],
ADD COLUMN     "uniform_returnable" BOOLEAN NOT NULL DEFAULT false;

