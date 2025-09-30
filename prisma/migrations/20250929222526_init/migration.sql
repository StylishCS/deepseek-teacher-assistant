/*
  Warnings:

  - You are about to drop the column `answers` on the `Question` table. All the data in the column will be lost.
  - You are about to drop the column `correctAnswer` on the `Question` table. All the data in the column will be lost.
  - Added the required column `answer` to the `Question` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "public"."Question" DROP COLUMN "answers",
DROP COLUMN "correctAnswer",
ADD COLUMN     "answer" INTEGER NOT NULL,
ADD COLUMN     "choices" TEXT[],
ADD COLUMN     "explanation" TEXT;
