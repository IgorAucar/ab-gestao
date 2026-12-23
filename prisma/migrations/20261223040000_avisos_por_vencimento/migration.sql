BEGIN;
ALTER TABLE "avisos_whatsapp" ADD COLUMN "vencimento" DATE;

-- Os avisos antigos não guardavam a data. Preserva a data disponível na conta.
UPDATE "avisos_whatsapp" a SET "vencimento" = d."vencimento"
FROM "despesas" d WHERE d.id = a."despesaId";

ALTER TABLE "avisos_whatsapp" ALTER COLUMN "vencimento" SET NOT NULL;
CREATE UNIQUE INDEX "avisos_whatsapp_despesaId_usuarioId_tipo_vencimento_key"
ON "avisos_whatsapp"("despesaId", "usuarioId", "tipo", "vencimento");
DROP INDEX "avisos_whatsapp_despesaId_usuarioId_tipo_key";
COMMIT;
