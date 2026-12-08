-- CreateEnum
CREATE TYPE "CategoriaDespesa" AS ENUM ('MATERIAL', 'MAO_DE_OBRA', 'TERCEIRIZADO', 'EQUIPE', 'GASOLINA', 'ALIMENTACAO', 'BOLETO', 'OUTRO');

-- CreateEnum
CREATE TYPE "RegraVencimento" AS ENUM ('QUINTO_DIA_UTIL', 'DIA_20');

-- AlterEnum
ALTER TYPE "TipoAnexo" ADD VALUE 'BOLETO';
ALTER TYPE "TipoAnexo" ADD VALUE 'COMPROVANTE';
ALTER TYPE "TipoAnexo" ADD VALUE 'NOTA_FISCAL';

-- AlterTable
ALTER TABLE "anexos" ADD COLUMN     "despesaId" TEXT,
ADD COLUMN     "medicaoId" TEXT,
ALTER COLUMN "servicoId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "medicoes" ADD COLUMN     "notaData" DATE,
ADD COLUMN     "notaNumero" TEXT,
ADD COLUMN     "recebidoEm" DATE,
ADD COLUMN     "valorEnviadoEm" DATE,
ADD COLUMN     "valorRecebido" DECIMAL(14,2);

-- CreateTable
CREATE TABLE "despesas" (
    "id" TEXT NOT NULL,
    "contratoId" TEXT NOT NULL,
    "categoria" "CategoriaDespesa" NOT NULL,
    "descricao" TEXT NOT NULL,
    "favorecido" TEXT,
    "valor" DECIMAL(14,2) NOT NULL,
    "vencimento" DATE NOT NULL,
    "pagoEm" DATE,
    "valorPago" DECIMAL(14,2),
    "observacao" TEXT,
    "servicoId" TEXT,
    "itemCustoId" TEXT,
    "pagamentoFixoId" TEXT,
    "competencia" TEXT,
    "ajustadoManualmente" BOOLEAN NOT NULL DEFAULT false,
    "criadoPorId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alteradoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "despesas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pagamentos_fixos" (
    "id" TEXT NOT NULL,
    "contratoId" TEXT NOT NULL,
    "pessoa" TEXT NOT NULL,
    "usuarioId" TEXT,
    "regra" "RegraVencimento" NOT NULL,
    "valor" DECIMAL(14,2) NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "inicioCompetencia" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alteradoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pagamentos_fixos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "despesas_itemCustoId_key" ON "despesas"("itemCustoId");

-- CreateIndex
CREATE INDEX "despesas_contratoId_vencimento_idx" ON "despesas"("contratoId", "vencimento");

-- CreateIndex
CREATE INDEX "despesas_servicoId_idx" ON "despesas"("servicoId");

-- CreateIndex
CREATE UNIQUE INDEX "despesas_pagamentoFixoId_competencia_key" ON "despesas"("pagamentoFixoId", "competencia");

-- CreateIndex
CREATE INDEX "pagamentos_fixos_contratoId_idx" ON "pagamentos_fixos"("contratoId");

-- CreateIndex
CREATE INDEX "anexos_despesaId_idx" ON "anexos"("despesaId");

-- CreateIndex
CREATE INDEX "anexos_medicaoId_idx" ON "anexos"("medicaoId");

-- AddForeignKey
ALTER TABLE "anexos" ADD CONSTRAINT "anexos_despesaId_fkey" FOREIGN KEY ("despesaId") REFERENCES "despesas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "anexos" ADD CONSTRAINT "anexos_medicaoId_fkey" FOREIGN KEY ("medicaoId") REFERENCES "medicoes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "despesas" ADD CONSTRAINT "despesas_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "contratos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "despesas" ADD CONSTRAINT "despesas_servicoId_fkey" FOREIGN KEY ("servicoId") REFERENCES "servicos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "despesas" ADD CONSTRAINT "despesas_itemCustoId_fkey" FOREIGN KEY ("itemCustoId") REFERENCES "itens_custo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "despesas" ADD CONSTRAINT "despesas_pagamentoFixoId_fkey" FOREIGN KEY ("pagamentoFixoId") REFERENCES "pagamentos_fixos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "despesas" ADD CONSTRAINT "despesas_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagamentos_fixos" ADD CONSTRAINT "pagamentos_fixos_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "contratos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pagamentos_fixos" ADD CONSTRAINT "pagamentos_fixos_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
