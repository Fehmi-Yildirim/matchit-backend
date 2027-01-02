-- CreateTable
CREATE TABLE "candidate_work_experience_translations" (
    "id" UUID NOT NULL,
    "workExperienceId" UUID NOT NULL,
    "locale" VARCHAR(2) NOT NULL,
    "jobTitle" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "candidate_work_experience_translations_pkey" PRIMARY KEY ("id")
);

-- Migrate existing work experience data to Dutch translations
INSERT INTO "candidate_work_experience_translations" (
    "id",
    "workExperienceId",
    "locale",
    "jobTitle",
    "companyName",
    "description",
    "createdAt",
    "updatedAt"
)
SELECT
    gen_random_uuid(),
    "id",
    'nl',
    "jobTitle",
    "companyName",
    "description",
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "candidate_work_experiences";

-- Remove translated fields from the main table
ALTER TABLE "candidate_work_experiences"
DROP COLUMN "jobTitle",
DROP COLUMN "companyName",
DROP COLUMN "description";

-- CreateIndex
CREATE INDEX "candidate_work_experience_translations_workExperienceId_idx"
ON "candidate_work_experience_translations"("workExperienceId");

-- CreateIndex
CREATE UNIQUE INDEX "candidate_work_experience_translations_workExperienceId_locale_key"
ON "candidate_work_experience_translations"("workExperienceId", "locale");

-- AddForeignKey
ALTER TABLE "candidate_work_experience_translations"
ADD CONSTRAINT "candidate_work_experience_translations_workExperienceId_fkey"
FOREIGN KEY ("workExperienceId")
REFERENCES "candidate_work_experiences"("id")
ON DELETE CASCADE
ON UPDATE CASCADE;