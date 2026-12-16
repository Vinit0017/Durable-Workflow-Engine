import prisma from "../config/db.config.js";
import { CustomError } from "../middleware/customErrorHandler.js";
import * as stepQueries from "../queries/runStep.queries.js";
import * as runStepAttemptQueries from "../queries/runStepAttempts.queries.js";

export function createStepRunner(runId, {maxAttempts = 10, workerId, initalDelay = 200}){
    const counts = new Map();

    function nextKey(name){
        const idx = counts.get(name) ?? 0;
        counts.set(name, idx + 1);
        return `${name}-${idx}`;
    }

    return {
        async run(name, fn, options={}){
            if(!name || typeof fn !== "function"){
                throw new CustomError("Run must have a name and an async function", 400, "Invalid run!");
            }

            const stepKey = nextKey(name);
            const limit = options.maxAttempts ?? maxAttempts;

            const existing = await stepQueries.findRunStep(runId, stepKey);
            if(existing && existing.status === "COMPLETED"){
                return existing.output;
            };

            let currentAttempt = existing?.attempts.attempt ?? 0;

            while(currentAttempt < limit){
                currentAttempt += 1;
                const stepAttempt = await prisma.$transaction(async (tx) =>{
                    await stepQueries.modifyRunSteps(runId, stepKey, tx);
                    return await runStepAttemptQueries.createRunStepAttempt(runId, stepKey, currentAttempt, workerId, tx);
                });

                try{
                    const raw = await fn();
                    const result = JSON.parse(JSON.stringify(raw) ?? null);
                    await stepQueries.successfulRunStep(runId, stepKey, result);
                    await runStepAttemptQueries.successRunStepAttempt((await stepAttempt).id)
                    return result;
                }
                catch(err){
                    const serializedError = {message: err.message, name: err.name};
                    await stepQueries.errorProneRunStep(runId, stepKey, serializedError);
                    await runStepAttemptQueries.failedRunStepAttempt((await stepAttempt).id, serializedError);
                    throw err;
                }
            }
        }
    };
};