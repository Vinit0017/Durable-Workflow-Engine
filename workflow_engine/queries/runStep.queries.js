import prisma from "../config/db.config.js";

export async function findRunStep(run_id, step_key, db=prisma) {
    return db.run_steps.findUnique({
        where:{
            run_id_step_key:{
                run_id: run_id,
                step_key: step_key,
            },
        },
    });
};

export async function modifyRunSteps(run_id, step_key, attempt, db=prisma) {
    const now = new Date();
    return db.run_steps.upsert({
        where:{
            run_id_step_key:{
                run_id: run_id,
                step_key: step_key
            }
        },
        update: {
            status: "RUNNING",  
            error: null,
            started_at: now,
            finished_at: null,
            attempt: attempt
        },
        create:{
            run_id: run_id,
            step_key: step_key,
            status: "RUNNING",
            started_at: now,
            attempt: attempt
        },
    });
};

export async function successfulRunStep(run_id, step_key, result, finished_at, next_attempt_at, db=prisma) {
    return db.run_steps.update({
        where:{
            run_id_step_key:{
                run_id: run_id,
                step_key: step_key,
            },
        },
        data:{
            status: "COMPLETED",
            output: result === undefined ? null : result,
            finished_at: finished_at,
            next_attempt_at: next_attempt_at,
        },
    });
};

export async function errorProneRunStep(run_id, step_key, error, status, finished_at, next_attempt_at, db=prisma) {
    return db.run_steps.update({
        where:{
            run_id_step_key:{
                run_id: run_id,
                step_key: step_key,
            },
        },
        data:{
            status: status,
            error:{message: error.message, name: error.name},
            finished_at: finished_at,
            next_attempt_at: next_attempt_at
        },
    });
};