ALTER TYPE "StatusAviso" ADD VALUE 'RESERVADO';
ALTER TYPE "StatusAviso" ADD VALUE 'CONFERIR';

BEGIN;
ALTER TABLE "avisos_whatsapp" ADD COLUMN "simulacao" BOOLEAN NOT NULL DEFAULT false;
UPDATE "avisos_whatsapp" SET "simulacao" = true WHERE "status" = 'SIMULADO';
CREATE UNIQUE INDEX "aviso_por_vencimento_e_modo"
ON "avisos_whatsapp"("despesaId", "usuarioId", "tipo", "vencimento", "simulacao");
DROP INDEX "avisos_whatsapp_despesaId_usuarioId_tipo_vencimento_key";
-- Propostas antigas não podem voltar a aprovar um custo já retirado.
UPDATE "itens_custo" p SET "ativo" = false FROM "itens_custo" original
WHERE p."substituiId" = original.id AND NOT original."ativo" AND p."ativo" AND NOT p."aprovado";
COMMIT;
