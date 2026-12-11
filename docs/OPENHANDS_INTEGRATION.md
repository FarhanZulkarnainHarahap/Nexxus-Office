# OpenHands integration (Phase 67)

The Programmer runs real coding work through the [OpenHands agent-server](https://github.com/OpenHands/software-agent-sdk) (MIT). The agent edits files and runs commands inside the agent-server container, which is the sandbox. Nothing it writes runs on the VPS host.

## Status

| Item | State |
|---|---|
| Client, run loop, deliverables, execution report | Implemented. Tested against a fake agent-server (`api/tests/openhands.test.ts`). |
| LLM relay (grant tokens, pinned model, call and token caps) | Implemented and tested. |
| Compose service `openhands` (profile `coding`) | Defined. Not yet started on production. |
| Live run against the real image | **Not verified yet.** |

Until `OPENHANDS_URL`, `OPENHANDS_SESSION_API_KEY` and `OPENHANDS_LLM_RELAY_URL` are all set, the Programmer keeps the old behaviour. In that mode it generates a ZIP of code and labels it "not executed".

## How a coding task runs

1. **Prepare the workspace.** The worker (`api/src/ai/coding/openhands.ts`) checks `/health`. It then creates `/workspace/nexxus/<companyId>/<projectId or taskId>` with `git init`, and uploads the task's authorized input files to `.nexxus-inputs/`. If the project is empty, a ZIP is unpacked into it.
2. **Issue a relay grant.** The worker issues a relay grant: a random `nxr_…` token that expires after `OPENHANDS_MAX_MINUTES + 5` minutes.
3. **Start the conversation.** The worker calls `POST /api/conversations` with:
   - `llm.model = openai/<OPENHANDS_MODEL>` (falls back to the employee's model, then `AI_DEFAULT_MODEL`);
   - `llm.base_url = OPENHANDS_LLM_RELAY_URL`, with the grant token as the API key;
   - the terminal, file editor and task tracker tools (names come from `GET /api/tools/`). There is no browser tool.
   - `NeverConfirm`;
   - `max_iterations`.

   The worker then runs the conversation.
4. **Poll until done.** The worker polls the conversation status and logs each terminal command to the task log. If the task is cancelled or paused, or the time limit is reached, the worker pauses the conversation.
5. **Deliver.** The worker:
   - zips the workspace inside the sandbox, skipping `node_modules`, `.git`, build output and inputs, with a 150 MB cap;
   - downloads the ZIP and stores it as a deliverable;
   - writes `execution-report.md` from the event log. The report contains the agent's final message, every terminal command with its real exit code, `git status`, errors and token usage.
6. **Report the outcome.** If the run is not `finished` (error, stuck or timeout), the partial ZIP and report are still attached, and the task fails with the reason.

## Security model

- **Container is the sandbox.** The `openhands` service is on the `sandbox` network only. It can reach the internet (for package installs) and the worker's relay port. It **cannot reach** PostgreSQL, Redis or 9Router.
  - It has no Docker socket and no host bind mounts. Its only volume is `openhands-workspace`.
  - Limits: 6 GB RAM, 4 CPUs, 2048 PIDs.
  - `no-new-privileges` is set, so the image's passwordless sudo does not work.
- **No real model key inside the sandbox.** AI-written code runs in the same container as the agent, so anything the agent holds must be treated as readable by that code. The agent therefore gets only a grant token. The relay (`api/src/ai/coding/llm-relay.ts`) runs inside the **worker** process, on `OPENHANDS_LLM_RELAY_PORT`, never published to the host. For each request it:
  - accepts only live grants;
  - overrides the model;
  - caps calls (`OPENHANDS_MAX_LLM_CALLS`) and tokens (`OPENHANDS_MAX_TOKENS`);
  - forwards to 9Router with the real key.

  The grant is revoked when the run ends.
- **Agent-server is authenticated.** The agent-server requires `X-Session-API-Key` (`OPENHANDS_SESSION_API_KEY`). `openhands-init` refuses to start the sandbox unless both keys are at least 32 characters, because an agent-server without a key is unauthenticated.

**Known limitations:**
- All projects share one sandbox container. One project's agent can see another project's directory under `/workspace/nexxus`. This is acceptable for the single-company deployment. Per-company containers are needed before multiple tenants can use it.
- Outbound internet from the sandbox is not filtered. A `DOCKER-USER` iptables rule blocking private ranges and `169.254.169.254` is recommended (it needs root).
- The image tag is `latest-python` until a versioned tag is verified with `docker pull`. Set `OPENHANDS_IMAGE` to pin it.

## Enabling on the VPS

Add the following to `deploy/.env.prod`. Generate the secrets on the server and never commit them.

```
OPENHANDS_URL=http://openhands:8000
OPENHANDS_SESSION_API_KEY=<openssl rand -hex 32>
OPENHANDS_SECRET_KEY=<openssl rand -hex 32>
OPENHANDS_LLM_RELAY_PORT=4100
OPENHANDS_LLM_RELAY_URL=http://worker:4100/v1
OPENHANDS_MODEL=<9router model with tool calling>
OPENHANDS_MAX_MINUTES=40
TASK_TIMEOUT_MS=3000000
```

Then run `docker compose --profile coding up -d openhands` and redeploy the worker. Keep `TASK_TIMEOUT_MS` above `OPENHANDS_MAX_MINUTES`.
