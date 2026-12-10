# Nexxus 9Router Hybrid Progress

Updated: 2026-12-02 (Asia/Jakarta)

## Discovery checkpoint

- Official upstream: `decolua/9router`, MIT license.
- Verified source tag: `v0.5.123`, commit `5ae63d22847e07042e235b40e1d926b65e509013`, package version `0.5.123`.
- Existing gateway `router.43-173-26-241.sslip.io` remains online and reports version `0.5.123`. Its health endpoint succeeds; model and settings endpoints correctly require authentication.
- New VPS directory `/opt/nexxus/9router` is empty, owned by `nexxusadmin`, and ready for an isolated deployment.
- Runtime state is SQLite at `$DATA_DIR/db/data.sqlite`; it contains providers, aliases, combos, API keys, settings and usage history. Official Docker deployment is supported.
- Selected image is pinned to the verified linux/amd64 manifest digest `sha256:8c0c9644f3707810f616fecc527d50e73ce7e7698126d993a73aa594171c27a6` rather than `latest`.

## Security and deployment design

- Bind 9Router only to `127.0.0.1:20128`; expose it solely through existing HTTPS Nginx at `router.nexxusstudio.my.id`.
- Require bearer API keys on `/v1/*`; use secure dashboard cookies and generated JWT/API-key secrets.
- Disable request/response body logging by default. Apply container resource bounds, `no-new-privileges`, dropped Linux capabilities, health checks and log rotation.
- Preserve the existing gateway unchanged for rollback. Do not transfer consumer subscription sessions or tokens through unsupported methods.
- ChatGPT Plus and Claude Pro are not treated as general-purpose API credits. Any supported official CLI/subscription connection requires explicit reauthorization on the new instance.

## Current status

- The pinned v0.5.123 container is deployed and healthy on loopback. Nginx exposes it at `https://router.nexxusstudio.my.id`; public health and version checks return 200, while `/v1/models` without a bearer key returns 401.
- Port 20128 is unreachable from the public internet. TLS, HSTS, CSP, `nosniff`, frame denial, streaming-oriented proxy buffering/timeouts, persistent storage, container health checks and resource bounds are active.
- The old gateway remains healthy and unchanged for rollback.
- The Owner completed the first dashboard login and replaced the generated initial password. The one-time password file and `INITIAL_PASSWORD` environment entry were then removed without reading or logging their values. A post-cleanup HTTPS health check returned 200 and unauthenticated `/v1/models` remained protected with 401.
- Existing provider configuration, aliases, usage history and SQLite backup remain `CONFIGURATION_REQUIRED`: authorized dashboard export or old-host access has not been supplied.
- Provider capabilities and free quotas remain `UNVERIFIED` until official documentation and live minimal probes confirm them.
- The encrypted 9Router backup scripts are staged and locally validated, but the systemd service/timer is not installed yet because that step requires interactive sudo. No encrypted 9Router backup is claimed yet.

## Next executable task

Install and verify the staged encrypted-backup timer. Then create a scoped gateway API key in the dashboard and reauthorize only officially supported providers or perform a reviewed/sanitized export migration; do not blindly transfer consumer OAuth sessions.

## OLLAMA_LOCAL_MULTI_MODEL_ENGINE

### Audit checkpoint — 2026-12-01

- Target identity verified: `nexxus-production`, Ubuntu 24.04, 16 vCPU Intel Xeon E5-2699 v4 under KVM, 31 GiB RAM with approximately 19 GiB available during the audit, 4 GiB unused swap, and 378 GiB free ext4 storage.
- No NVIDIA runtime or detected display/GPU device is available. The deployment is therefore CPU-only. Ollama is not installed and port 11434 is unused.
- Existing production load was low during the point-in-time audit. PostgreSQL, Redis, Nexxus Office, Docker and 9Router remain preserved; this is not evidence that sustained inference has no provider fair-use impact.
- Official Ollama catalog availability was confirmed for `llama3.2:3b`, `qwen3:4b`, `gemma3:4b`, `qwen2.5-coder:7b`, `qwen3:8b`, and `deepseek-r1:8b`. No model is `VERIFIED_ACTIVE` yet because no live inference has run.
- A separate official-image Docker deployment is staged. Initial limits are 8 vCPU, 12 GiB RAM, one loaded model, one parallel request, queue depth 8, context 4096, and five-minute idle unloading. Persistent models use `/opt/nexxus/data/ollama`; host access binds only to `127.0.0.1:11434`; 9Router reaches it through `nexxus-9router_default`.
- Official Ollama `0.40.19` is installed as container `nexxus-ollama` and reports healthy. Docker confirms the 12 GiB memory limit, 8-vCPU quota and `unless-stopped` recovery policy. The API responds on `127.0.0.1:11434`; a direct external connection to port 11434 is refused. Existing 9Router health remains successful.
- The encrypted 9Router backup completed and verified an encrypted archive. Its systemd timer is active. Backup restoration remains to be rehearsed against an isolated temporary target before production readiness can be claimed.
- The first sequential model passed health, inference and resource checks. Remaining approved models are introduced and validated one at a time.

### First model verification — 2026-12-01

- `llama3.2:3b` is `VERIFIED_ACTIVE`: GGUF, 3.2B parameters, Q4_K_M, 2,019,393,189 bytes, digest `a80c4f17acd55265feec403c7aef86be0c25983ab279d83f3bcd3abbcb5b8b72`, Llama 3.2 Community License. The catalog advertises completion and tool-call capabilities.
- A bounded cold inference returned exactly `OLLAMA_OK`. Measured cold load was 18.54 seconds and total latency was 22.80 seconds; the five-token generation rate was approximately 2.30 tokens/second. This small sample is not a capacity guarantee.
- Structured JSON validation passed with exact parsed output and measured 1.51 output tokens/second. A required `add` tool call returned the correct function and integer arguments. Streaming passed with six content chunks; cold TTFT was 16.13 seconds and total latency 23.22 seconds.
- `keep_alive: 0` unloaded the model, `/api/ps` returned zero loaded models, available host RAM remained approximately 18 GiB, and swap remained unused. The configured runtime context remains 4096 even though the model metadata advertises a much larger maximum.
- The approved second model completed its pull and bounded verification; evidence and its non-thinking limitation are recorded below.

### Second model and 9Router probe checkpoint — 2026-12-01

- `qwen3:4b` is installed: GGUF, 4.0B, Q4_K_M, 2,497,293,931 bytes, digest `359d7dd4bcdab3d86b87d73ac27966f4dbb9f5efdfcc75d34a8764a09474fae7`. Ollama advertises completion, tools and thinking.
- The model is `VERIFIED_ACTIVE_WITH_LIMITATION`. Thinking mode separated 117 reasoning characters from the exact final answer `4`; 40 output tokens took 26.87 seconds at approximately 2.95 tokens/second. Two non-thinking probes instead narrated the instruction, so non-thinking instruction following is not verified. Route it only as a bounded reasoning model until broader evaluation passes.
- The 9Router Ollama Local connection is active at `http://nexxus-ollama:11434`. Source audit of the exact deployed v0.5.123 commit found the dashboard custom-model probe hard-codes a 15-second timeout and asks for up to 1024 tokens. CPU-local models can therefore show a dashboard timeout despite a healthy provider. This is a probe limitation; real inference must still be verified through 9Router before integration completion.
- A bounded metrics collector now records service health, installed/loaded models, digests, quantization, capabilities, memory, swap, storage and load average without credentials. Its initial output is mode 600. Request count, queue depth, token totals and fallback history still require a metered gateway integration and are not represented as available.
- `gemma3:4b` is `VERIFIED_ACTIVE`: GGUF, 3.9B, Q4_K_M, 3,350,272,403 bytes, digest `68ceab7e468a31c988b44d5a4984a0e21f58c4f7158c6ce29c1804babac38df7`. A cold text probe returned exactly `GEMMA_OK` in 14.34 seconds (12.37-second load, 5.59 output tokens/second). A deterministic red PNG vision probe returned `red` in 47.2 seconds at 4.93 output tokens/second. Unload passed.
- 9Router routed `ollama-local/llama3.2:3b` successfully with HTTP 200 and exact `ROUTER_OK` in 11.72 seconds. Usage reporting returned 2,030 prompt tokens and 4 completion tokens. This proves real 9Router-to-Ollama inference.
- 9Router reached `ollama-local/qwen3:4b` with HTTP 200, but its approximately 2,023-token injected context caused a 160-token reasoning budget to end with no final answer; a 512-token retry lost the SSH client before completion. Qwen remains unsuitable as a default 9Router route until prompt overhead is reduced and a bounded final answer passes.
- The `qwen2.5-coder:7b` download was explicitly stopped after the Owner selected Gemma as the active local model. A dashboard card added before installation correctly returned model-not-found and should remain removed. No Coder capability is claimed.

### Office integration and current routing checkpoint — 2026-12-02

- Nexxus Office API, worker and web are deployed on the same VPS. The API uses the internal 9Router Docker network and a server-side API key; neither the key nor Ollama port 11434 is exposed publicly.
- Public Office/API/Socket.IO validation passed at `office.nexxusstudio.my.id`; 9Router remained healthy through the Nginx cutover.
- `gemma3:4b` remains verified directly through Ollama for text and vision. Its 9Router route is still `DEGRADED`: post-restart probes encountered the gateway provider circuit breaker even though direct Ollama returned `DIRECT_OK`. Do not claim Gemma as a verified 9Router default until a bounded routed response passes after the provider/circuit state is repaired.
- Remaining Master Prompt 2 work includes the metered monitoring UI, request/token/latency accounting, monitoring timer and restart recovery drill, local/cloud fallback validation, routed Gemma repair, capacity checks under controlled concurrency, and final documentation/security audit.

### Rollback

Stop and remove only the `nexxus-ollama` Compose project under `/opt/nexxus/ollama`. Preserve `/opt/nexxus/data/ollama` unless the Owner separately authorizes deletion. Removing Ollama must not alter the existing 9Router stack or old gateway.
