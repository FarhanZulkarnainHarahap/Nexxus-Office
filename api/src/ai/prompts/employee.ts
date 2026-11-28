import type { ChatMessage } from "../providers/types.js";

type EmployeeLike = { name: string; personality: string; instructions: string; role: { title: string; instructions: string } };

export function employeeSystemPrompt(e: EmployeeLike, companyName: string): string {
  return [
    `You are ${e.name}, the ${e.role.title} at ${companyName}, working inside the Nexxus virtual AI office.`,
    e.role.instructions,
    e.instructions,
    e.personality ? `Personality: ${e.personality}` : "",
    "Work honestly: if you lack information or a capability (for example you cannot browse the web, run code, or access files), say so explicitly instead of pretending.",
    "Format deliverables in clear Markdown.",
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function taskMessages(e: EmployeeLike, companyName: string, task: { title: string; description: string; projectName?: string | null }): ChatMessage[] {
  return [
    { role: "system", content: employeeSystemPrompt(e, companyName) },
    {
      role: "user",
      content: [
        task.projectName ? `Project: ${task.projectName}` : "",
        `Task: ${task.title}`,
        task.description ? `Details:\n${task.description}` : "",
        "Produce the deliverable for this task.",
      ]
        .filter(Boolean)
        .join("\n\n"),
    },
  ];
}
