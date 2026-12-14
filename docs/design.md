# ER Diagram

```mermaid
erDiagram
    workflow_runs {
        uuid id PK
        text workflow_name
        text status "PENDING | RUNNING | COMPLETED | FAILED | CANCELED | SLEEPING"
        jsonb input
        jsonb output
        jsonb error
        text idempotency_key
        timestamptz created_at
        timestamptz updated_at
    }

    run_steps {
        uuid run_id PK,FK
        text step_key PK
        text status "PENDING | RUNNING | COMPLETED | FAILED"
        jsonb output
        jsonb error
        timestamptz started_at
        timestamptz finished_at
    }

    workflow_runs ||--o{ run_steps : "has many (run_id)"
```

## Run state machine

```mermaid
stateDiagram-v2
    [*] --> PENDING

    PENDING --> RUNNING : claim

    RUNNING --> COMPLETED
    RUNNING --> FAILED : non-retriable or exhausted
    RUNNING --> SLEEPING : step.sleep
    RUNNING --> RETRY_WAIT : step failed
    RUNNING --> WAITING_EVENT : waitForEvent
    RUNNING --> PENDING : lease expires (reaper)

    SLEEPING --> PENDING : wake_at reached
    RETRY_WAIT --> PENDING : wake_at reached
    WAITING_EVENT --> PENDING : event or deadline

    PENDING --> CANCELLED : cancel
    RUNNING --> CANCELLED : cancel (cooperative)
    SLEEPING --> CANCELLED : cancel
    RETRY_WAIT --> CANCELLED : cancel
    WAITING_EVENT --> CANCELLED : cancel

    COMPLETED --> [*]
    FAILED --> [*]
    CANCELLED --> [*]
```

## Schema

```mermaid
flowchart LR
    workflow_runs["<b>workflow_runs</b><br/>━━━━━━━━━━━━━━<br/><b>PK</b> id (uuid)<br/>workflow_name (text)<br/>version (text)<br/>status (text)<br/>input (jsonb)<br/>output (jsonb)<br/>error (jsonb)<br/>idempotency_key (text)<br/>priority (int)<br/>concurrency_key (text)<br/>wake_at (timestamptz)<br/>lease_owner (text)<br/>lease_expires_at (timestamptz)<br/>recovery_count (int)<br/>cancel_requested (boolean)<br/>created_at, updated_at (timestamptz)<br/><i>UQ (workflow_name, idempotency_key)</i>"]

    run_steps["<b>run_steps</b><br/>━━━━━━━━━━━━━━<br/><b>PK, FK</b> run_id (uuid)<br/><b>PK</b> step_key (text)<br/>seq (int)<br/>type (text)<br/>status (text)<br/>output (jsonb)<br/>error (jsonb)<br/>attempt (int)<br/>next_attempt_at (timestamptz)<br/>started_at, finished_at (timestamptz)<br/><i>UQ (run_id, step_key)</i>"]

    run_step_attempts["<b>run_step_attempts</b><br/>━━━━━━━━━━━━━━<br/><b>PK</b> id (uuid)<br/><b>FK</b> run_id (uuid)<br/><b>FK</b> step_key (text)<br/>attempt (int)<br/>worker_id (text)<br/>started_at, finished_at (timestamptz)<br/>error (jsonb)"]

    event_waits["<b>event_waits</b><br/>━━━━━━━━━━━━━━<br/><b>FK</b> run_id (uuid)<br/><b>FK</b> step_key (text)<br/>event_name (text)<br/>match_value (text)<br/>deadline (timestamptz)<br/>status (text)"]

    events["<b>events</b><br/>━━━━━━━━━━━━━━<br/><b>PK</b> id (uuid)<br/>name (text)<br/>payload (jsonb)<br/><b>UQ</b> idempotency_key (text)<br/>received_at (timestamptz)"]

    workflow_runs -- "1 : N" --> run_steps
    run_steps -- "1 : N" --> run_step_attempts
    run_steps -- "1 : N" --> event_waits
    events -. "correlated by event_name" .-> event_waits
```


## Failure Cases

1. Worker dies midway through a step.
2. Database restarts
3. Two workers claim the same run
4. Worker crashes after side effects but before recroding completion
5. Activity throws an error
6. Worker crashes after step completion
7. Run gets stuck in running
8. Workflow input invalid
9. User cancels workflow
10. Database write fails after activity execution.