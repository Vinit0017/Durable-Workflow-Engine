/*
  Warnings:

  - A unique constraint covering the columns `[run_id,step_key,attempt]` on the table `run_step_attempts` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "run_step_attempts" DROP CONSTRAINT "run_step_attempts_run_id_fkey";

-- AlterTable
ALTER TABLE "run_steps" ADD CONSTRAINT "run_steps_pkey" PRIMARY KEY ("run_id", "step_key");

-- DropIndex
DROP INDEX "run_steps_run_id_step_key_key";

-- CreateIndex
CREATE UNIQUE INDEX "run_step_attempts_run_id_step_key_attempt_key" ON "run_step_attempts"("run_id", "step_key", "attempt");

-- AddForeignKey
ALTER TABLE "run_step_attempts" ADD CONSTRAINT "run_step_attempts_run_id_step_key_fkey" FOREIGN KEY ("run_id", "step_key") REFERENCES "run_steps"("run_id", "step_key") ON DELETE CASCADE ON UPDATE CASCADE;
