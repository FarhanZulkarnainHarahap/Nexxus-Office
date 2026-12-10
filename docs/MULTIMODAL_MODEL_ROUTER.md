# Verified model routing

Implementation: `api/src/ai/providers/model-router.ts` and `registry.ts`.

Current executable adapter supports text chat, structured output and streaming through the configured OpenAI-compatible gateway. A live probe observes chat, streaming, JSON mode, tool calling and token-usage reporting separately. A model listing alone is not verification. Text probes never authorize image/video/audio generation, embeddings or computer use.

All task/private-chat/group-chat workers resolve the employee's database provider ID within its company, then select the registered runtime key. Unknown, disabled, foreign-company or unsupported endpoint/credential configuration fails closed; it never silently uses the primary gateway. Existing IDs and selections are preserved.

Routing uses fresh observed capabilities, requested modality, provider/model preference, configuration, observed latency and circuit state. It attempts at most three compatible candidates. Retryable failures open a 60-second circuit after three failures. Authentication errors, cancellation and partially emitted streaming responses do not fall back. The worker facade currently restricts candidates to the selected provider; cross-provider fallback policy remains pending explicit company/employee configuration. Models must already be verified to act as fallback candidates.

Unknown context limits and prices remain null. A cost-constrained route rejects unknown pricing instead of treating it as free. Provider price ingestion, quality history and full budget enforcement remain pending. No media adapter is advertised as operational.

`POST /api/v1/ai/providers/:id/test` (owner/admin) persists observed probe flags in `AIModel.verification`. `GET /api/v1/ai/model-catalog` returns company-scoped verification without secrets or configuration fingerprints. Snapshots expire after 24 hours and are invalidated by a hash of server configuration. Worker selection restores compatible snapshots. Automatic first-use probes also populate the process cache; use the provider-test action for durable verification. Probe errors are not persisted verbatim.

Migration `20261130000100_model_verification` only adds a JSONB column with an empty default; it does not reset data or change model/employee identifiers.

Validation on 2026-11-30: the configured gateway listed 42 models; its default model passed actual chat, streaming, JSON, tool-calling and usage probes. One actual routed text response succeeded. This does not validate media capabilities, fallback against two live providers, or all discovered models. Failure/circuit/cancellation/fallback tests use explicit test doubles; persistence/isolation tests use test-owned PostgreSQL records.

## Media integration configuration

The media registry is implemented in `api/src/ai/media/`. It exposes the seven required families: Nano Banana, GPT Image, FLUX, ComfyUI, Wan Video, Veo, and Kling. A family with no server configuration is returned as `CONFIGURATION_REQUIRED`; a configured family remains `UNVERIFIED` until a real request produces a validated artifact. It never creates a placeholder image or video.

Set `MEDIA_PROVIDER_CONFIG_FILE` to a server-owned JSON file. The configuration supplies an explicit provider ID, family, model identifier, base URL, operation list, credential environment-variable name, and one of three supported contracts: OpenAI Images, an asynchronous JSON job, or a synchronous JSON response. For JSON providers, the operator must provide the exact request and response bindings. This avoids guessing each provider's endpoint, workflow, or model identifier. Secrets stay in the environment; the authenticated catalog deliberately exposes neither endpoints nor secret names.

The transport rejects non-approved origins, redirects, embedded URL credentials, oversized responses, invalid base64, HTML/JSON masquerading as media, and artifact types that do not match the requested operation. Credentials are sent only to the configured API origin and are never forwarded to download URLs. Async submission returns a persistent job handle; polling does not resubmit work. Full visual quality assessment and remote cancellation are pending the quality-gate/runtime phases.

Gateway discovery on 2026-11-30 found 42 configured models. Twenty-nine advertised vision input; none advertised image output, image editing, or video output. `OPTIONS /images/generations` returned 200, while edit and video routes returned 404. An empty validation request to the generation route returned a missing-model error, which establishes only that a route exists. The sanitized inventory is in `docs/checkpoints/gateway-models-20261130.json`; `api/scripts/audit-gateway.ts` repeats the read-only inventory. SSH inspection of the gateway server was unavailable with the credentials present in this workspace. These observations do not verify generation.

For provider contract references, configure against the provider's current authorized documentation rather than assumptions: [OpenAI Images](https://developers.openai.com/api/docs/guides/image-generation), [Black Forest Labs API](https://help.bfl.ai/articles/8446125349-quickstart-guide), and [ComfyUI server routes](https://docs.comfy.org/development/comfyui-server/comms_routes). Veo and Kling remain `UNVERIFIED` pending an authorized current contract and configured access.

Pending Phase 1.2: actual verified image/video/audio/embedding executions, durable routing policies, price/resource metadata, per-employee fallback settings and complete UI configuration. Missing integration access must remain BLOCKED/UNVERIFIED. Never put provider API keys in employee chat.
