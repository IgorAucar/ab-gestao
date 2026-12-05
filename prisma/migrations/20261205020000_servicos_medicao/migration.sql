-- CreateEnum
CREATE TYPE "StatusServico" AS ENUM ('REGISTRADO', 'ORCADO', 'APROVADO', 'AUTORIZADO', 'MEDIDO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "TipoCusto" AS ENUM ('MATERIAL', 'MAO_DE_OBRA', 'TERCEIRIZADO', 'OUTRO');

-- CreateEnum
CREATE TYPE "TipoAnexo" AS ENUM ('FOTO', 'COTACAO', 'CALCULO', 'AUTORIZACAO', 'PROPOSTA', 'OUTRO');

-- CreateEnum
CREATE TYPE "StatusMedicao" AS ENUM ('ABERTA', 'FECHADA');

-- CreateTable
CREATE TABLE "servicos" (
    "id" TEXT NOT NULL,
    "contratoId" TEXT NOT NULL,
    "numero" INTEGER NOT NULL,
    "titulo" TEXT NOT NULL,
    "local" TEXT NOT NULL,
    "descricao" TEXT,
    "status" "StatusServico" NOT NULL DEFAULT 'REGISTRADO',
    "valorOrcado" DECIMAL(14,2),
    "valorFinal" DECIMAL(14,2),
    "autorizacaoData" DATE,
    "autorizacaoReferencia" TEXT,
    "medicaoId" TEXT,
    "criadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alteradoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "servicos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "itens_custo" (
    "id" TEXT NOT NULL,
    "servicoId" TEXT NOT NULL,
    "tipo" "TipoCusto" NOT NULL,
    "descricao" TEXT NOT NULL,
    "fornecedor" TEXT,
    "valor" DECIMAL(14,2) NOT NULL,
    "aprovado" BOOLEAN NOT NULL DEFAULT false,
    "aprovadoEm" TIMESTAMP(3),
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "substituiId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "itens_custo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "anexos" (
    "id" TEXT NOT NULL,
    "servicoId" TEXT NOT NULL,
    "tipo" "TipoAnexo" NOT NULL,
    "nomeOriginal" TEXT NOT NULL,
    "chave" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "tamanho" INTEGER NOT NULL,
    "enviadoPorId" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "anexos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historico_servicos" (
    "id" TEXT NOT NULL,
    "servicoId" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "acao" TEXT NOT NULL,
    "detalhe" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historico_servicos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medicoes" (
    "id" TEXT NOT NULL,
    "contratoId" TEXT NOT NULL,
    "referencia" TEXT NOT NULL,
    "status" "StatusMedicao" NOT NULL DEFAULT 'ABERTA',
    "valorTotal" DECIMAL(14,2),
    "fechadaEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "alteradoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "medicoes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "servicos_contratoId_status_idx" ON "servicos"("contratoId", "status");

-- CreateIndex
CREATE INDEX "servicos_medicaoId_idx" ON "servicos"("medicaoId");

-- CreateIndex
CREATE UNIQUE INDEX "servicos_contratoId_numero_key" ON "servicos"("contratoId", "numero");

-- CreateIndex
CREATE INDEX "itens_custo_servicoId_idx" ON "itens_custo"("servicoId");

-- CreateIndex
CREATE UNIQUE INDEX "anexos_chave_key" ON "anexos"("chave");

-- CreateIndex
CREATE INDEX "anexos_servicoId_idx" ON "anexos"("servicoId");

-- CreateIndex
CREATE INDEX "historico_servicos_servicoId_criadoEm_idx" ON "historico_servicos"("servicoId", "criadoEm");

-- CreateIndex
CREATE UNIQUE INDEX "medicoes_contratoId_referencia_key" ON "medicoes"("contratoId", "referencia");

-- AddForeignKey
ALTER TABLE "servicos" ADD CONSTRAINT "servicos_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "contratos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "servicos" ADD CONSTRAINT "servicos_medicaoId_fkey" FOREIGN KEY ("medicaoId") REFERENCES "medicoes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "servicos" ADD CONSTRAINT "servicos_criadoPorId_fkey" FOREIGN KEY ("criadoPorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "itens_custo" ADD CONSTRAINT "itens_custo_servicoId_fkey" FOREIGN KEY ("servicoId") REFERENCES "servicos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "anexos" ADD CONSTRAINT "anexos_servicoId_fkey" FOREIGN KEY ("servicoId") REFERENCES "servicos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "anexos" ADD CONSTRAINT "anexos_enviadoPorId_fkey" FOREIGN KEY ("enviadoPorId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historico_servicos" ADD CONSTRAINT "historico_servicos_servicoId_fkey" FOREIGN KEY ("servicoId") REFERENCES "servicos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historico_servicos" ADD CONSTRAINT "historico_servicos_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "usuarios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medicoes" ADD CONSTRAINT "medicoes_contratoId_fkey" FOREIGN KEY ("contratoId") REFERENCES "contratos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
