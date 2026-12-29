-- CreateEnum
CREATE TYPE "CandidateGender" AS ENUM ('MALE', 'FEMALE', 'NON_BINARY', 'OTHER', 'PREFER_NOT_TO_SAY');

-- CreateEnum
CREATE TYPE "EmploymentSituation" AS ENUM ('EMPLOYED', 'JOB_SEEKER', 'STUDENT', 'SELF_EMPLOYED', 'OTHER');

-- CreateEnum
CREATE TYPE "WorkingHoursType" AS ENUM ('OFFICE_HOURS', 'VARIABLE_SHIFTS');

-- AlterTable
ALTER TABLE "candidates" ADD COLUMN     "address" TEXT,
ADD COLUMN     "availableForWork" BOOLEAN,
ADD COLUMN     "city" TEXT,
ADD COLUMN     "country" TEXT,
ADD COLUMN     "dateOfBirth" TIMESTAMP(3),
ADD COLUMN     "drivingLicenseCategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "employmentSituation" "EmploymentSituation",
ADD COLUMN     "gender" "CandidateGender",
ADD COLUMN     "maximumHoursPerWeek" INTEGER,
ADD COLUMN     "minimumHoursPerWeek" INTEGER,
ADD COLUMN     "phoneNumber" TEXT,
ADD COLUMN     "postalCode" TEXT,
ADD COLUMN     "workingHoursType" "WorkingHoursType";

-- CreateTable
CREATE TABLE "candidate_profile_translations" (
    "id" UUID NOT NULL,
    "candidateId" UUID NOT NULL,
    "locale" VARCHAR(2) NOT NULL,
    "headline" TEXT,
    "summary" TEXT,
    "competencies" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "interests" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "candidate_profile_translations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidate_courses" (
    "id" UUID NOT NULL,
    "candidateId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "candidate_courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidate_course_translations" (
    "id" UUID NOT NULL,
    "courseId" UUID NOT NULL,
    "locale" VARCHAR(2) NOT NULL,
    "name" TEXT NOT NULL,
    "institution" TEXT,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "candidate_course_translations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "candidate_profile_translations_candidateId_idx" ON "candidate_profile_translations"("candidateId");

-- CreateIndex
CREATE UNIQUE INDEX "candidate_profile_translations_candidateId_locale_key" ON "candidate_profile_translations"("candidateId", "locale");

-- CreateIndex
CREATE INDEX "candidate_courses_candidateId_idx" ON "candidate_courses"("candidateId");

-- CreateIndex
CREATE INDEX "candidate_course_translations_courseId_idx" ON "candidate_course_translations"("courseId");

-- CreateIndex
CREATE UNIQUE INDEX "candidate_course_translations_courseId_locale_key" ON "candidate_course_translations"("courseId", "locale");

-- AddForeignKey
ALTER TABLE "candidate_profile_translations" ADD CONSTRAINT "candidate_profile_translations_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_courses" ADD CONSTRAINT "candidate_courses_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "candidates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_course_translations" ADD CONSTRAINT "candidate_course_translations_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "candidate_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
