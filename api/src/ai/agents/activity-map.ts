/**
 * Maps a role/task kind to the animation-level activity the 3D office should show while
 * the employee is *actually* executing work. The frontend owns the animation itself.
 */
export function workingActivity(roleKey: string, taskKind: string): { activity: string; label: string } {
  const k = `${roleKey}:${taskKind}`;
  if (/research/.test(k)) return { activity: "reading", label: "Researching" };
  if (/project-manager|planning|coordinat/.test(k)) return { activity: "meeting", label: "Coordinating" };
  if (/qa|test/.test(k)) return { activity: "computer", label: "Testing" };
  if (/designer|design/.test(k)) return { activity: "computer", label: "Designing" };
  if (/data-entry|data/.test(k)) return { activity: "typing", label: "Processing data" };
  if (/programmer|code/.test(k)) return { activity: "typing", label: "Coding" };
  if (/admin|ceo/.test(k)) return { activity: "writing", label: "Writing" };
  return { activity: "computer", label: "Working" };
}
