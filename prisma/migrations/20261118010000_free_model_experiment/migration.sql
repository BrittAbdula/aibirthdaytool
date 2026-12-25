ALTER TABLE "ApiLog" ADD COLUMN "freeModelV1" TEXT;
CREATE INDEX "ApiLog_freeModelV1_userId_timestamp_idx" ON "ApiLog"("freeModelV1", "userId", timestamp);
