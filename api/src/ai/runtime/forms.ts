import { z } from "zod";

/** Declarative form contract. It intentionally has no expressions, HTML or executable callbacks. */
export const formFieldKinds = ["text", "textarea", "number", "email", "url", "date", "time", "select", "multiselect", "radio", "checkbox", "toggle", "color", "image", "video", "audio", "file", "spreadsheet", "table", "repeat", "asset", "integration", "workspace", "model", "credential"] as const;
const option = z.object({ value: z.string().max(100), label: z.string().max(200) }).strict();
const scalar = z.union([z.string().max(10_000), z.number().finite(), z.boolean(), z.null()]);
const boundedValue: z.ZodType<unknown> = z.lazy(() => z.union([
  scalar,
  z.array(boundedValue).max(100),
  z.record(z.string().max(100), boundedValue).refine(value => Object.keys(value).length <= 100, "Too many properties"),
]));
const field = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/), label: z.string().min(1).max(200), kind: z.enum(formFieldKinds), required: z.boolean().default(false),
  description: z.string().max(500).optional(), placeholder: z.string().max(200).optional(), defaultValue: boundedValue.optional(),
  options: z.array(option).max(100).optional(), min: z.number().finite().optional(), max: z.number().finite().optional(),
  visibleWhen: z.object({ field: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/), equals: z.union([z.string(), z.number(), z.boolean(), z.null()]) }).strict().optional(),
}).strict();
export const formSchema = z.object({ id: z.string().regex(/^[a-z][a-z0-9-]{0,63}$/), version: z.literal(1), title: z.string().min(1).max(200), description: z.string().max(1000).optional(), fields: z.array(field).min(1).max(60) }).strict().superRefine((form, ctx) => {
  const ids = new Set<string>();
  for (const [index, entry] of form.fields.entries()) {
    if (ids.has(entry.id)) ctx.addIssue({ code: "custom", path: ["fields", index, "id"], message: "Field IDs must be unique" });
    ids.add(entry.id);
    if (["select", "multiselect", "radio"].includes(entry.kind) && !entry.options?.length) ctx.addIssue({ code: "custom", path: ["fields", index, "options"], message: "Options are required" });
  }
  for (const [index, entry] of form.fields.entries()) if (entry.visibleWhen && !ids.has(entry.visibleWhen.field)) ctx.addIssue({ code: "custom", path: ["fields", index, "visibleWhen"], message: "Conditional field must exist" });
});
export type DynamicForm = z.infer<typeof formSchema>;

/** Creates the safe built-in form used when an agent asks clarification questions. */
export function clarificationForm(questions: string[]): DynamicForm {
  const asksForAsset = questions.some(question => /\b(asset|image|photo|logo|file|video|audio|reference)\b/i.test(question));
  const fields: DynamicForm["fields"] = questions.slice(0, asksForAsset ? 57 : 60).map((question, index) => ({
    id: `answer_${index + 1}`, label: question.slice(0, 200), kind: "textarea", required: true,
  }));
  if (asksForAsset) fields.push(
    { id: "asset_resolution", label: "How should the missing asset be supplied?", kind: "radio", required: true, options: [{ value: "provide", label: "Choose an existing file" }, { value: "generate", label: "Authorize the employee to generate it" }] },
    { id: "asset_file", label: "Authorized file", kind: "file", required: true, visibleWhen: { field: "asset_resolution", equals: "provide" } },
    { id: "asset_generation_brief", label: "Generation instructions", kind: "textarea", required: true, visibleWhen: { field: "asset_resolution", equals: "generate" } },
  );
  return formSchema.parse({
    id: "agent-clarification",
    version: 1,
    title: "Additional information required",
    fields,
  });
}

const text = (id: string, label: string, required = false) => ({ id, label, kind: "text" as const, required });
const area = (id: string, label: string, required = false) => ({ id, label, kind: "textarea" as const, required });
const file = (id: string, label: string) => ({ id, label, kind: "file" as const, required: false });
const templates = {
  "product-image": { title: "Product image requirements", fields: [text("product_name", "Product name", true), text("brand_name", "Brand name"), text("product_category", "Product category"), area("product_description", "Product description", true), text("packaging_shape", "Packaging shape"), { ...text("packaging_color", "Packaging color"), kind: "color" as const }, file("logo", "Logo"), file("reference_image", "Reference image"), text("photography_style", "Photography style"), text("background", "Background"), text("aspect_ratio", "Aspect ratio"), { id: "variations", label: "Number of variations", kind: "number" as const, required: true, min: 1, max: 20 }] },
  website: { title: "Website requirements", fields: [text("project_name", "Project name", true), text("business_type", "Business type", true), area("features", "Required features", true), text("framework", "Preferred framework"), text("database", "Database"), text("authentication", "Authentication"), { ...text("brand_colors", "Brand colors"), kind: "color" as const }, file("logo", "Logo"), { ...text("reference_website", "Reference website"), kind: "url" as const }, text("deployment_target", "Deployment target")] },
  video: { title: "Video requirements", fields: [area("purpose", "Video purpose", true), area("product_details", "Product details"), { id: "duration", label: "Duration in seconds", kind: "number" as const, required: true, min: 1, max: 3600 }, text("aspect_ratio", "Aspect ratio"), text("resolution", "Resolution"), text("visual_style", "Visual style"), text("script_preference", "Script preference"), file("reference_assets", "Reference assets"), text("voice_language", "Voice-over language"), text("target_platform", "Target platform")] },
  "data-entry": { title: "Data entry requirements", fields: [file("source_file", "Source file"), text("destination", "Destination", true), { ...text("target_crm", "Target CRM"), kind: "integration" as const }, { ...text("target_spreadsheet", "Target spreadsheet"), kind: "workspace" as const }, text("target_worksheet", "Target worksheet"), { id: "field_mapping", label: "Field mapping", kind: "table" as const, required: true }, text("duplicate_handling", "Duplicate handling"), text("write_mode", "Append or update mode"), area("validation_rules", "Validation rules")] },
  interior: { title: "Interior design requirements", fields: [text("room_type", "Room type", true), text("dimensions", "Dimensions", true), text("design_style", "Design style", true), { id: "budget", label: "Budget", kind: "number" as const, required: false, min: 0 }, area("furniture", "Furniture requirements"), area("materials", "Material preferences"), file("reference_photos", "Reference photos"), text("lighting", "Lighting preference"), text("output_format", "Output format")] },
  research: { title: "Research requirements", fields: [text("topic", "Research topic", true), area("objective", "Research objective", true), text("target_market", "Target market"), text("date_range", "Date range"), area("sources", "Preferred sources"), text("report_format", "Report format"), text("depth", "Research depth")] },
  administration: { title: "Administration requirements", fields: [text("document_type", "Document type", true), area("purpose", "Document purpose", true), text("audience", "Target audience"), { id: "sections", label: "Required sections", kind: "repeat" as const, required: false }, file("branding", "Branding"), text("output_format", "Output format"), { ...text("deadline", "Deadline"), kind: "date" as const }] },
} as const;

export type FormTemplateId = keyof typeof templates;
export function formTemplate(id: FormTemplateId): DynamicForm { return formSchema.parse({ id, version: 1, ...templates[id] }); }
export function listFormTemplates() { return (Object.keys(templates) as FormTemplateId[]).map(id => formTemplate(id)); }

const resourceKinds = new Set(["image", "video", "audio", "file", "spreadsheet", "asset", "workspace", "model", "integration"]);
function visible(entry: DynamicForm["fields"][number], values: Record<string, unknown>) { return !entry.visibleWhen || values[entry.visibleWhen.field] === entry.visibleWhen.equals; }
function empty(value: unknown) { return value === undefined || value === null || value === "" || (Array.isArray(value) && !value.length); }

/** Validates values only; file-like fields carry server-authorized IDs, never paths or credentials. */
export function validateFormSubmission(schema: DynamicForm, values: unknown, partial = false) {
  const input = z.record(z.string().max(64), boundedValue).refine(value => Object.keys(value).length <= 60, "Too many values").safeParse(values);
  if (!input.success) return { ok: false as const, errors: { _form: "Values must be an object" } };
  const errors: Record<string, string> = {};
  const allowed = new Set(schema.fields.map(entry => entry.id));
  for (const key of Object.keys(input.data)) if (!allowed.has(key)) errors[key] = "Unknown field";
  for (const entry of schema.fields) {
    if (!visible(entry, input.data)) continue;
    const value = input.data[entry.id];
    if (entry.required && !partial && empty(value)) { errors[entry.id] = "Required"; continue; }
    if (empty(value)) continue;
    if (["text", "textarea", "date", "time", "color"].includes(entry.kind) && (typeof value !== "string" || value.length > 10_000)) errors[entry.id] = "Must be bounded text";
    else if (entry.kind === "number" && (typeof value !== "number" || !Number.isFinite(value))) errors[entry.id] = "Must be a number";
    else if (entry.kind === "email" && (typeof value !== "string" || !z.email().safeParse(value).success)) errors[entry.id] = "Must be an email";
    else if (entry.kind === "url" && (typeof value !== "string" || !z.url().safeParse(value).success)) errors[entry.id] = "Must be a URL";
    else if (["checkbox", "toggle"].includes(entry.kind) && typeof value !== "boolean") errors[entry.id] = "Must be true or false";
    else if (entry.kind === "multiselect" && (!Array.isArray(value) || value.some(v => typeof v !== "string" || !entry.options?.some(o => o.value === v)))) errors[entry.id] = "Contains an invalid option";
    else if (["select", "radio"].includes(entry.kind) && (typeof value !== "string" || !entry.options?.some(o => o.value === value))) errors[entry.id] = "Choose an allowed option";
    else if (resourceKinds.has(entry.kind) && (typeof value !== "string" || !z.cuid().safeParse(value).success)) errors[entry.id] = "Choose an authorized item";
    else if (entry.kind === "credential") errors[entry.id] = "Credentials cannot be submitted through forms";
    else if (["table", "repeat"].includes(entry.kind) && (!Array.isArray(value) || value.length > 100 || value.some(row => !row || typeof row !== "object" || Array.isArray(row)))) errors[entry.id] = "Must be a bounded row list";
    if (typeof value === "number" && entry.min !== undefined && value < entry.min) errors[entry.id] = `Must be at least ${entry.min}`;
    if (typeof value === "number" && entry.max !== undefined && value > entry.max) errors[entry.id] = `Must be at most ${entry.max}`;
  }
  return Object.keys(errors).length ? { ok: false as const, errors } : { ok: true as const, values: input.data };
}
