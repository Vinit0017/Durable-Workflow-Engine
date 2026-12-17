import prisma from "../config/db.config.js";
import { NonRetriableError, StepRetryScheduleError } from "../middleware/customErrorHandler.js";
import * as stepQueries from "../queries/runStep.queries.js";
import * as runStepAttemptQueries from "../queries/runStepAttempts.queries.js";

export function createStepRunner(runId, {maxAttempts = 10, workerId, initialDelay = 200}){
    const counts = new Map();

    function nextKey(name){
        const idx = counts.get(name) ?? 0;
        counts.set(name, idx + 1);
        return `${name}-${idx}`;
    }

    return {
        async run(name, fn, {maxAttempts = 3, initialDelay = 100} ={}){
            if(!name || typeof fn !== "function"){
                throw new NonRetriableError("Run must have a name and an async function", "INVALID_RUN", "Invalid run!");
            }

            const stepKey = nextKey(name);
            const limit = maxAttempts;

            const existing = await stepQueries.findRunStep(runId, stepKey);
            if(existing && existing.status === "COMPLETED"){
                return existing.output;
            };

            let currentAttempt = existing?.attempt ?? 0;

            while(currentAttempt < limit){
                currentAttempt += 1;
                const stepAttempt = await prisma.$transaction(async (tx) =>{
                    await stepQueries.modifyRunSteps(runId, stepKey, currentAttempt, tx);
                    return await runStepAttemptQueries.createRunStepAttempt(runId, stepKey, currentAttempt, workerId, tx);
                });

                try{
                    const raw = await fn();
                    const result = JSON.parse(JSON.stringify(raw) ?? null);
                    const finishedAt = new Date();
                    await stepQueries.successfulRunStep(runId, stepKey, result, finishedAt, null);
                    await runStepAttemptQueries.successRunStepAttempt(stepAttempt.id)
                    return result;
                }
                catch(err){
                    const exhausted = currentAttempt >= limit;
                    
                    const finishedAt = exhausted ? new Date(): null;
                    const status = exhausted ? "FAILED": "PENDING";
                    const serializedError = {message: err.message, name: err.name};
                    
                    const nextAttemptAt = exhausted ? null: new Date(Date.now() + initialDelay * 2 ** (currentAttempt - 1));
                    console.log({ currentAttempt, initialDelay, delayMs: initialDelay * 2 ** (currentAttempt - 1) });
                    await stepQueries.errorProneRunStep(runId, stepKey, serializedError, status, finishedAt, nextAttemptAt);
                    await runStepAttemptQueries.failedRunStepAttempt(stepAttempt.id, serializedError);
                    
                    if(exhausted || err?.class === "nonRetriable")throw err;

                    throw new StepRetryScheduleError(nextAttemptAt, stepKey);
                };
            };
        }
    };
};