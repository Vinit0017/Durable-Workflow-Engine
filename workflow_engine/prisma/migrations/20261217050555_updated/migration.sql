/*
  Warnings:

  - Added the required column `attempt` to the `run_steps` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "run_steps" ADD COLUMN     "attempt" INTEGER NOT NULL,
ADD COLUMN     "next_attempt_at" TIMESTAMP(3);
