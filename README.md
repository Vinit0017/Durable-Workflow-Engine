# Durable Workflow Engine

## Core Design

A durable workflow is an ordinary async function whose side effects are wrapped in step calls. The engine stores every step's result in Postgres. If the process dies, any worker re-runs the function from the top. 
Completed steps return their stored result instantly instead of executing again, so the function fast-forwards to where it stopped. Sleeps and waits are not held in memory. The run is parked in database with a wake time or a wait condition, and a worker if free to do something else.

## SDK Design

```
const engine = createEngine({databaseUrl: process.env.DATABASE});
engine.workflow = ("order-fulfillment", async({input, step}) =>{
    const payment = await step.run("charge-card", () => charge(input.card, input.total));

    const step.sleep("let-warehouse-pick", "10s");

    const approval = await step.waitForEvent("manager-approval", {even: "order-approved", timeout: "1m", matchKey: "orderId"});

    if(!approval) return {status: "timed-out"};

    await step.run("send-confirmation", () =>
        sendEmail(input: email, payment.id)
    );

    return {status: "shipped", paymentId: payment.id};
});
```

## Status: Ongoing

## Quick Start

```
# 1. Start your local PostgreSQL service (if not already running)
# On Ubuntu / Linux:
sudo service postgresql start
# On Windows: start the "postgresql-x64-..." service from Services or pg_ctl

# 2. Push schema or apply migrations & generate Prisma client
npx prisma db push
npx prisma generate

# 3. Run the example workflow & verification script
node --env-file=.env examples/run-demo.js
```

## API Refrence Table

| Method | Path | Request Body/ Params | Response | Notes |
|--- | --- | --- | --- | --- |
|```POST``` | ```/v1/runs``` | Body ``` {workflow, input, idempotencyKey} ``` | ```201``` on new run and ```200``` on a duplicate ```idempotencykey```, ```400``` if unknown workflow | Enforces unique  ``` (workflow_name, idempotency_key)``` when ```idempotecny_key``` is supplied. |
|```GET``` | ```/v1/runs/:id```| Path param: ```id``` | ```200``` with run + ordered steps, ```404``` if not found | Returns step execution history alongside run status, ```input```, ```output```, and ```error```.|
|```GET``` | ```/v1/runs```| Query: ```limit?``` (max: ```100```, default: ```20```), ```cursor``` | ```200``` with ```{steps, nextCursor}``` | Keyset/cursor pagination orderd by ```created_at DESC, id DESC``` |
|```GET``` | ```/v1/health```| None | ```200``` with ```{status: "ok"}``` (or error if DB unreachable) | Checks database connectivity via ```SELECT 1```|


# How it works (v1)

 1. **Registration & Enqueue**: Workflows register via `engine.workflow(name, handler).` Calling `engine.start(name, input, {idempotencyKey})` checks for an existing ```(workflow_name, idomptency_key)` match first and otherwise inserts a `PENDING` row into `workflow_runs`.
 2. **Atomic Claiming**: `Worker` polls every `500ms` up to `concurrency` in-flight runs per process. Inside a trasaction, `claimNextRun` selects the oldest `PENDING` run using `FOR UPDATE SKIP LOCKED` and fllips its status to `RUNNING` before committing.
 3. **Memoized Step Execution**: The exectuor builds a per-run `step` context with an occurence counter (`<name>-<index>`). Each `step.run(name,fn)` looks up `(run_ud, step_key)` in `run_steps`.
    - **Completed hit** : Returns the stored `output` directly without calling `fn()`.
    - **Miss or non-completed**: Marks the step `RUNNING`, executes `fn()`, persists `COMPLETED`  + `output` (or `FAILED` + `error`), and rethrows on failure.
 4. **Completion**: When the handler resolves, the run moves to `COMPLETED` with `output`. If an unhandled error escapes a step or handler, thr un moves to `FAILED` with `error`.

# Known Gaps

 - **No lease expiration or crash recovery**: If a worker dies mid-run while a row is RUNNING, the run stays RUNNING until lease/recovery support is added (lease_owner, lease_expires_at, recovery_count).

 - **At-least-once step execution**: A crash after fn() produces a side effect but before run_steps saves COMPLETED causes fn() to run again on retry; steps must remain idempotent.

 - **No step retry backoff or attempt log**: Failed steps bubble immediately and fail the run instead of retrying with backoff or recording separate rows in run_step_attempts.

 - **No sleep or external event waits**: Workflows cannot pause until a timestamp (wake_at) or wait for external events (events / event_waits) or cooperative cancellation (cancel_requested).

 - **Nondeterministic workflow edits**: Replaying against changed step ordering, conditional branches, or loop counts can mismatch <name>-<index> keys.

 - **No containerized deployment setup yet**: Docker is not used for separate container yet.

  - **No Binary Backoff for failed attempts**: Currently there is no binary backoff for the failed attempts.