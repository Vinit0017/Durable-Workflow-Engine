-- CreateTable
CREATE TABLE "run_step_attempts" (
    "id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "error" JSONB,

    CONSTRAINT "run_step_attempts_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "run_step_attempts" ADD CONSTRAINT "run_step_attempts_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "workflow_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
