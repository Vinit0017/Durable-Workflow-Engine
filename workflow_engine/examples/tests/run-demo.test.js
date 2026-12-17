import assert from "node:assert/strict";
import { createEngine } from "../../src/engine.js";
import { registerOrderFullfillment } from "../order-fullfillment.js";
import { executeClaimedRun } from "../../src/executor.js";
import prisma from "../../config/db.config.js";
import { NonRetriableError } from "../../middleware/customErrorHandler.js";

async function main() {
    await prisma.workflow_runs.deleteMany();
    const engine = createEngine({db: prisma});
    registerOrderFullfillment(engine);

    //1. Idempotent start check
    const first = await engine.start(
        "order-fulfillment",
        {orderId: "ord_101", amount: 1499, items: ["keyboard"], email: "buyer@example.com"},
        {idempotencyKey: "idem-ord-101"}
    );

    const duplicate = await engine.start(
        "order-fulfillment",
        {orderId: "ord_101", amount:1499, items: ["keyboard"], email: "buyer@example.com"},
        {idempotencyKey: "idem-ord-101"}
    );

    assert.equal(first.created, true);
    assert.equal(duplicate.created, false);
    assert.equal(first.run.id, duplicate.run.id);

    //2. Drive the run to completed
    await executeClaimedRun(engine, first.run);
    const completed = await prisma.workflow_runs.findUnique({
        where: {id: first.run.id},
        include: {steps: true},
    });
    assert.equal(completed.status, "COMPLETED");
    assert.equal(completed.steps.length, 3);

    //3. Memoization text: pre-completed step is skipped on replay
    let spyRun = false;
    engine.workflow("memo-check", async({step}) =>{
        const val = await step.run("fetch-once", async () =>{
            spyRun = true;
            return "fresh-value";
        });
        return val;
    });

    const {run: memoRun} = await engine.start("memo-check", {});
    await prisma.run_steps.create({
        data:{
            run_id: memoRun.id,
            step_key: "fetch-once-0",
            status: "COMPLETED",
            attempt: 1,
            output: "cached-value",
            started_at: new Date(),
            finished_at: new Date(),
        },
    });
    await executeClaimedRun(engine, memoRun);
    const memoResult = await prisma.workflow_runs.findUnique({ where: {id: memoRun.id}});
    assert.equal(spyRun, false);
    assert.equal(memoResult.output, "cached-value");

    //4. JSON round-trip gotchas: undefined becomes null, Date becomes ISO string, BigInt throws unless converted
    engine.workflow("json-gotchas", async({step}) =>{
        const undefOut = await step.run("undef-step", async () => undefined);
        const dateOut = await step.run("date-step", async () => new Date("2026-12-08T00:00:00.000Z"));
        return { undefOut, dateOut};
    });

    const { run: jsonRun } = await engine.start("json-gotchas", {});
    await executeClaimedRun(engine, jsonRun);
    const done = await prisma.workflow_runs.findUnique({ where: { id: jsonRun.id } });
    assert.equal(done.status, "COMPLETED");
    assert.equal(done.output.undefOut, null);
    assert.equal(done.output.dateOut, "2026-12-08T00:00:00.000Z");

    engine.workflow("always-fails", async ({ step }) => {
        await step.run("boom", async () => { throw new NonRetriableError("Payment gateway timeout", "Payment Failure", "Non Retriable Payment failure"); });
    });
    const { run: failRun } = await engine.start("always-fails", {});
    await executeClaimedRun(engine, failRun);
    const failed = await prisma.workflow_runs.findUnique({ where: { id: failRun.id } });
    assert.equal(failed.status, "FAILED");
    assert.match(failed.error.message, /Payment gateway timeout/);

    console.log("All checks passed.");
    await prisma.$disconnect();
}

main();