ALTER TABLE "ApiLog" ADD COLUMN "freeModelV2" TEXT;
CREATE INDEX "ApiLog_freeModelV2_userId_timestamp_idx" ON "ApiLog"("freeModelV2", "userId", timestamp);
