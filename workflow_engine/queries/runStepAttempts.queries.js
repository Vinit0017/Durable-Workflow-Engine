import prisma from "../config/db.config.js";

export async function createRunStepAttempt(runId, stepKey, currentAttempt, workerId, db=prisma){
    return db.run_step_attempts.create({
        data:{
            run_id: runId,
            step_key: stepKey,
            attempt: currentAttempt,
            worker_id: workerId,
            started_at: new Date()
        }
    });
};

export async function successRunStepAttempt(id, db=prisma) {
    return db.run_step_attempts.update({
        where:{
            id: id,
        },
        data:{
            finished_at: new Date()
        }
    })
};

export async function failedRunStepAttempt(id, error, db=prisma) {
    return db.run_step_attempts.update({
        where:{
            id: id,
        },
        data:{
            error: error,
            finished_at: new Date()
        }
    });
}