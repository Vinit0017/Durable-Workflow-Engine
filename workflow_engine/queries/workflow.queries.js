import prisma from "../config/db.config.js";

export async function createWorkflowRun(name, input, status, idempotencyKey, db=prisma) {
    return db.workflow_runs.create({
        data:{
            workflow_name: name,
            input: input,
            status: status,
            idempotency_key: idempotencyKey
        },
    });
};

export async function findWorkflowRunWithIdempotency(name, idempotencyKey, db=prisma) {
    return db.workflow_runs.findUnique({
        where:{
            workflow_name_idempotency_key:{
                workflow_name: name,
                idempotency_key: idempotencyKey,
            },
        },
    });
};

export async function findWorkflowRun(id, db=prisma) {
    return db.workflow_runs.findUnique({
        where:{
            id: id,
        },
        include:{
            steps:{
                orderBy: {started_at: "asc"},
            },
        },
    });
};

export async function updateWorkflowStatus(id, status, db=prisma) {
    return db.workflow_runs.update({
        where:{
            id: id,
        },
        data:{
            status: status,
        },
    });
};

export async function updateManyWorkflowStatus(initalStatus, initialWakeAt, finalStatus, finalWakeAt, db=prisma) {
    return db.workflow_runs.updateMany({
        where:{
            status: initalStatus,
            wake_at: {lte: initialWakeAt}
        },
        data:{
            status: finalStatus,
            wake_at: finalWakeAt
        }
    })
}

export async function failedWorkflowRun(id, status, error, wake_at, db=prisma) {
    return db.workflow_runs.update({
        where:{
            id: id,
        },
        data:{
            status: status,
            error: error,
            wake_at: wake_at,
        },
    });
}

export async function successfulWorkflowRun(id, status, output, wake_at, db=prisma) {
    return db.workflow_runs.update({
        where:{
            id: id,
        },
        data: {
            status: status,
            output: output === undefined ? null: output,
            error: null,
            wake_at: wake_at,
        },
    });
};

export async function findWorkflowRuns(cursor, limit, db=prisma) {
    return db.workflow_runs.findMany({
        take: limit + 1,
        ...(cursor && {
            cursor: {id: cursor},
            skip: 1,
        }),
        orderBy: [{created_at: "desc"},{id: "desc"}],
    });
};