-- CreateTable
CREATE TABLE "Item" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "imagePath" TEXT NOT NULL,
    "tags" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "ChoiceEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "itemAId" TEXT NOT NULL,
    "itemBId" TEXT NOT NULL,
    "choice" TEXT NOT NULL,
    "winnerId" TEXT,
    "loserId" TEXT,
    "responseTimeMs" INTEGER NOT NULL,
    "reasonTag" TEXT,
    CONSTRAINT "ChoiceEvent_itemAId_fkey" FOREIGN KEY ("itemAId") REFERENCES "Item" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ChoiceEvent_itemBId_fkey" FOREIGN KEY ("itemBId") REFERENCES "Item" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ChoiceEvent_winnerId_fkey" FOREIGN KEY ("winnerId") REFERENCES "Item" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ChoiceEvent_loserId_fkey" FOREIGN KEY ("loserId") REFERENCES "Item" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "SessionPair" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionId" TEXT NOT NULL,
    "itemAId" TEXT NOT NULL,
    "itemBId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SessionPair_itemAId_fkey" FOREIGN KEY ("itemAId") REFERENCES "Item" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "SessionPair_itemBId_fkey" FOREIGN KEY ("itemBId") REFERENCES "Item" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Item_slug_key" ON "Item"("slug");

-- CreateIndex
CREATE INDEX "ChoiceEvent_sessionId_createdAt_idx" ON "ChoiceEvent"("sessionId", "createdAt");

-- CreateIndex
CREATE INDEX "ChoiceEvent_choice_createdAt_idx" ON "ChoiceEvent"("choice", "createdAt");

-- CreateIndex
CREATE INDEX "SessionPair_sessionId_createdAt_idx" ON "SessionPair"("sessionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SessionPair_sessionId_itemAId_itemBId_key" ON "SessionPair"("sessionId", "itemAId", "itemBId");
