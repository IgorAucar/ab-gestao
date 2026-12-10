-- CreateEnum
CREATE TYPE "TipoAviso" AS ENUM ('SETE_DIAS', 'UM_DIA');

-- CreateEnum
CREATE TYPE "StatusAviso" AS ENUM ('ENVIANDO', 'ENVIADO', 'SIMULADO', 'ERRO');

-- AlterTable
ALTER TABLE "usuarios" ADD COLUMN     "avisosWhatsapp" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "whatsapp" TEXT;

-- CreateTable
CREATE TABLE "avisos_whatsapp" (
    "id" TEXT NOT NULL,
    "despesaId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "tipo" "TipoAviso" NOT NULL,
    "status" "StatusAviso" NOT NULL,
    "telefone" TEXT NOT NULL,
    "tentativas" INTEGER NOT NULL DEFAULT 1,
    "mensagemId" TEXT,
    "erro" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alteradoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "avisos_whatsapp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "avisos_whatsapp_criadoEm_idx" ON "avisos_whatsapp"("criadoEm");

-- CreateIndex
CREATE UNIQUE INDEX "avisos_whatsapp_despesaId_usuarioId_tipo_key" ON "avisos_whatsapp"("despesaId", "usuarioId", "tipo");

-- AddForeignKey
ALTER TABLE "avisos_whatsapp" ADD CONSTRAINT "avisos_whatsapp_despesaId_fkey" FOREIGN KEY ("despesaId") REFERENCES "despesas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "avisos_whatsapp" ADD CONSTRAINT "avisos_whatsapp_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
