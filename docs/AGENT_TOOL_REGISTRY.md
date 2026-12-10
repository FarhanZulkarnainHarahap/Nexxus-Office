# Agent tool registry

The shared registry is `api/src/ai/runtime/capabilities.ts`. Trusted server code registers adapters with Zod input/output schemas, required permissions, availability, approval requirements, model requirements, resource bounds and validation requirements. Registration rejects duplicate IDs. Invocation checks authorization before running a handler, validates bounded JSON input and validates output. Unavailable and approval-required adapters fail closed. No client or model can register executable code.

`GET /api/v1/ai/capabilities` requires authentication and exposes definitions without storage keys, credentials or handlers. Availability means an adapter is installed; invocation still requires a valid task assignment and permissions. Empty supported-model lists mean the deterministic tool does not call a model.

Nine existing tools are registered: `files.list`, `docs.extract`, `data.profile`, `data.clean`, `code.inspect`, `code.package`, `design.wireframe`, `layout.analyze`, `report.write`. These perform the existing real file/database operations. They do not imply shell execution, browsing, generated images/video, CRM integration or Blender capability.

Every existing tool entry checks task/company/project/employee ownership against PostgreSQL, employee activation and role. `Employee.permissions.deniedTools` can additionally deny tools; it cannot grant tools outside the role allow-list. File-consuming tools resolve supplied file IDs against authorized task/project/dependency inputs instead of trusting a supplied storage key. Report generation runs through the registry's complete validation path. The other legacy typed callers share the authorization boundary; generic registry callers also receive schema validation.

Approval execution, durable tool event streaming, budgets beyond bounded input, dynamically configured external integrations and specialist tool implementations are pending later subphases. Registry handlers are server-owned; adding an in-process adapter does not require rebuilding the UI. There is no remote plugin loader yet.

Validation: `capabilities.test.ts` covers registration, schemas, permissions, availability and approval failures. `capability-report.test.ts` runs all nine adapters on real test-owned records/files, verifies report/CSV/XLSX/ZIP/SVG output, and rejects forged contexts and invalid file references. Test fixtures are independent of the user's company.
