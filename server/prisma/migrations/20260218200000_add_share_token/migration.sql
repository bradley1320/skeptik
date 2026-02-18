-- AlterTable
ALTER TABLE "Scan" ADD COLUMN "shareToken" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Scan_shareToken_key" ON "Scan"("shareToken");
