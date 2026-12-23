-- CreateTable
CREATE TABLE "limites_login" (
    "chave" TEXT NOT NULL,
    "falhas" INTEGER NOT NULL,
    "expiraEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "limites_login_pkey" PRIMARY KEY ("chave")
);

-- CreateIndex
CREATE INDEX "limites_login_expiraEm_idx" ON "limites_login"("expiraEm");
