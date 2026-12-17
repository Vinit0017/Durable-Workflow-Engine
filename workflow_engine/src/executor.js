import prisma from "../config/db.config.js";
import { createStepRunner } from "./step.js";
import { findNextWorkflowRun } from "../queries/raw.queries.js";
import * as engineQueries from "../queries/workflow.queries.js";

export async function claimNextRun() {
    const result = prisma.$transaction(async (tx) =>{
        const rows = await findNextWorkflowRun(tx);

        if(!rows.length) return null;

        const claimed = await engineQueries.updateWorkflowStatus(rows[0].id, "RUNNING", tx);
        
        return claimed;
    });
    return result;
};

export async function executeClaimedRun(engine, run, workerId) {
    const {workflows} = engine;
    const handler = workflows.get(run.workflow_name);

    if(!handler) {
        const error = {message: `Missing workflow hander: ${run.workflow_name}`, name: "MissingHandlerError"};
        await engineQueries.failedWorkflowRun(run.id, "FAILED", error);
        return;
    }

    const step = createStepRunner(run.id, {workerId});

    try{
        const output = await handler({input: run.input, step});
        return await engineQueries.successfulWorkflowRun(run.id, "COMPLETED", output, null);
    }catch(err){
        if(err?.code === "STEP_RETRY_SCHEDULED"){
            return engineQueries.failedWorkflowRun(run.id, "WAITING", null, err.nextAttemptAt);
        }
        const error = {message: err.message, name: err.name};
        return await engineQueries.failedWorkflowRun(run.id, "FAILED", error, null);
    }
};