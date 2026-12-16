/*
  Warnings:

  - You are about to drop the column `workerId` on the `run_step_attempts` table. All the data in the column will be lost.
  - Added the required column `step_key` to the `run_step_attempts` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "run_step_attempts" DROP COLUMN "workerId",
ADD COLUMN     "step_key" TEXT NOT NULL,
ADD COLUMN     "worker_id" TEXT;
