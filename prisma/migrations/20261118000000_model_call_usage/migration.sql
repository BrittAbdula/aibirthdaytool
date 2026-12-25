CREATE TABLE "ModelCallUsage" (
  "id" SERIAL PRIMARY KEY,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "cardId" TEXT,
  "provider" TEXT NOT NULL,
  "stage" TEXT NOT NULL,
  "attempt" INTEGER NOT NULL,
  "model" TEXT NOT NULL,
  "providerModel" TEXT,
  "taskId" TEXT,
  "providerRequestId" TEXT,
  "httpStatus" INTEGER,
  "providerCode" TEXT,
  "providerMessage" TEXT,
  "retryAfter" TEXT,
  "outcome" TEXT NOT NULL,
  "inputTokens" INTEGER,
  "outputTokens" INTEGER,
  "totalTokens" INTEGER,
  "credits" DOUBLE PRECISION,
  "costUsd" DOUBLE PRECISION
);
CREATE UNIQUE INDEX "ModelCallUsage_taskId_key" ON "ModelCallUsage"("taskId");
CREATE INDEX "ModelCallUsage_cardId_idx" ON "ModelCallUsage"("cardId");
CREATE INDEX "ModelCallUsage_createdAt_idx" ON "ModelCallUsage"("createdAt");
