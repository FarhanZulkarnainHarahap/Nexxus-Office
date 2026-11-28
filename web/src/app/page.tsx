import { AuthGate } from "@/components/dashboard/auth-gate";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";

export default function OfficePage() {
  return (
    <AuthGate allowGuest>
      <DashboardShell />
    </AuthGate>
  );
}
