import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { createEngine } from "../../src/engine.js";
import prisma from "../../config/db.config.js";
import { RetriableError } from "../../middleware/customErrorHandler.js";
import { claimNextRun, executeClaimedRun } from "../../src/executor.js";

// claimNextRun() picks up ANY pending run, so start from a clean slate.
// Child rows (run_steps, run_step_attempts) are removed by onDelete: Cascade.
before(async () => {
    await prisma.workflow_runs.deleteMany();
});

after(async () => {
    await prisma.$disconnect();
});

test("step retries with binary backoff, releases run to WAITING, and completes after wake_at", async () => {
    const engine = createEngine({ db: prisma });
    const dueRunPoller = engine.createDueRunPoller({intervalMs: 20});
    try{ 
        dueRunPoller.start();
        const baseDelayMs = 100;
        const workerId = "w-test";
        

        let attempts = 0;
        const failedAt = []; // timestamp taken right before each forced failure

        engine.workflow("flaky-payment", async ({ step }) => {
            return step.run(
                "charge",
                async () => {
                    attempts += 1;
                    if (attempts < 3) {
                        failedAt.push(Date.now());
                        throw new RetriableError(
                            `transient failure #${attempts}`,
                            "FORCED_ERROR",
                            "FORCED_RETRIABLE_ERROR"
                        );
                    }
                    return { paid: true, attempts };
                },
                { maxAttempts: 3, initialDelay: baseDelayMs }
            );
        });

        const { run } = await engine.start("flaky-payment", { orderId: "ord_backoff_1" });

        // ---- Attempt 1: fails, schedules ~100ms backoff, run becomes WAITING ----
        const claimed1 = await claimNextRun();
        assert.ok(claimed1, "Run should be claimable immediately after start");
        assert.equal(claimed1.id, run.id);
        await executeClaimedRun(engine, claimed1, workerId);

        const afterAttempt1 = await prisma.workflow_runs.findUnique({ where: { id: run.id } });
        const stepAfter1 = await prisma.run_steps.findUnique({
            where: { run_id_step_key: { run_id: run.id, step_key: "charge-0" } },
        });

        assert.equal(attempts, 1);
        assert.equal(afterAttempt1.status, "WAITING");
        assert.ok(afterAttempt1.wake_at, "wake_at should be set while WAITING");

        // Measure from the moment of failure, not from before the claim/DB work.
        const gap1Ms = new Date(afterAttempt1.wake_at).getTime() - failedAt[0];
        assert.ok(
            gap1Ms >= 95 && gap1Ms <= 160,
            `Expected ~100ms first backoff, got ${gap1Ms}`
        );
        assert.equal(stepAfter1.attempt, 1);

        // ---- Attempt 2: wait past first backoff, fails again, ~200ms backoff ----
        await delay(150);
        const claimed2 = await claimNextRun();
        assert.ok(claimed2, "Run should be claimable after first wake_at passes");
        await executeClaimedRun(engine, claimed2, workerId);

        const afterAttempt2 = await prisma.workflow_runs.findUnique({ where: { id: run.id } });
        const stepAfter2 = await prisma.run_steps.findUnique({
            where: { run_id_step_key: { run_id: run.id, step_key: "charge-0" } },
        });
        assert.equal(attempts, 2);
        assert.equal(afterAttempt2.status, "WAITING");
        assert.equal(stepAfter2.attempt, 2);

        const gap2Ms = new Date(afterAttempt2.wake_at).getTime() - failedAt[1];
        assert.ok(
            gap2Ms >= 195 && gap2Ms <= 260,
            `Expected ~200ms second backoff, got ${gap2Ms}`
        );

        // ---- Attempt 3: wait past second backoff, succeeds, run completes ----
        await delay(300);
        const claimed3 = await claimNextRun();
        assert.ok(claimed3, "Run should be claimable after second wake_at passes");
        await executeClaimedRun(engine, claimed3, workerId);

        const finalRun = await prisma.workflow_runs.findUnique({ where: { id: run.id } });
        const finalStep = await prisma.run_steps.findUnique({
            where: { run_id_step_key: { run_id: run.id, step_key: "charge-0" } },
        });
        const attemptRows = await prisma.run_step_attempts.findMany({
            where: { run_id: run.id, step_key: "charge-0" },
            orderBy: { attempt: "asc" },
        });

        assert.equal(attempts, 3);
        assert.equal(finalRun.status, "COMPLETED");
        assert.equal(finalRun.wake_at, null);
        assert.deepEqual(finalRun.output, { paid: true, attempts: 3 });

        assert.equal(finalStep.status, "COMPLETED");
        assert.deepEqual(
            attemptRows.map((a) => a.attempt),
            [1, 2, 3]
        );
        assert.equal(attemptRows[0].error?.message, "transient failure #1");
        assert.equal(attemptRows[1].error?.message, "transient failure #2");
        assert.equal(attemptRows[2].error, null);
    }
    finally{ await dueRunPoller.stop()}
});