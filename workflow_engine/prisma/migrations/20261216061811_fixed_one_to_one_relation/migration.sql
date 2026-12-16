/*
  Warnings:

  - A unique constraint covering the columns `[run_id]` on the table `run_step_attempts` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "run_step_attempts_run_id_key" ON "run_step_attempts"("run_id");
