"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { AppShell } from "@/components/app/app-shell";
import { Avatar, Badge, Empty, Skeleton } from "@/components/ui/misc";
import { Input, Select } from "@/components/ui/form";
import { useEmployees } from "@/services/queries";
import { employeeStatusMeta } from "@/lib/status";
import { HireButton } from "@/components/employees/hire-dialog";

const CharacterStage = dynamic(() => import("@/three/characters/CharacterStage"), { ssr: false });

export default function EmployeesPage() {
  const { data, isLoading, error } = useEmployees();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const list = useMemo(() => (data ?? []).filter((e) => (!status || e.state?.status === status) && (e.name + e.role.title).toLowerCase().includes(q.toLowerCase())), [data, q, status]);
  return (
    <AppShell title="Employees" subtitle="Your AI team — real task state and simulated daily life are shown separately." actions={<HireButton />}>
      <div className="mb-4 h-[300px] overflow-hidden rounded-xl border border-line bg-gradient-to-b from-[#2a2147] to-[#151225]" aria-label="Character lineup">
        {data && <CharacterStage roles={data.map((e) => e.role.key)} models={data.map((e) => e.modelUrl)} clip="idle" camera={[0, 1.05, 5.2]} target={[0, 0.82, 0]} />}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <Input placeholder="Search name or role" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" aria-label="Search employees" />
        <Select value={status} onChange={(e) => setStatus(e.target.value)} className="max-w-[180px]" aria-label="Filter by status">
          <option value="">All statuses</option>
          {Object.entries(employeeStatusMeta).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </Select>
      </div>
      {isLoading && <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28" />)}</div>}
      {error && <Empty>Couldn&apos;t load employees.</Empty>}
      {data && list.length === 0 && <Empty>No employees match.</Empty>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((e) => {
          const st = e.state?.status ?? "OFFLINE";
          return (
            <Link key={e.id} href={`/employees/${e.id}`} className="group rounded-xl border border-line bg-card/70 p-4 transition-colors hover:border-accent/50">
              <div className="flex items-center gap-3">
                <Avatar name={e.name} src={e.avatarUrl} color={e.accentColor} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-semibold">{e.name}</div>
                  <div className="truncate text-[12px] text-muted">{e.role.title}</div>
                </div>
                <Badge tone={employeeStatusMeta[st].tone === "primary" ? "primary" : employeeStatusMeta[st].tone === "success" ? "success" : employeeStatusMeta[st].tone === "warning" ? "warning" : "muted"}>{employeeStatusMeta[st].label}</Badge>
              </div>
              <div className="mt-3 truncate text-[12px] text-subtle">
                {e.currentTask ? <>Working on: <span className="text-fg/90">{e.currentTask.title}</span></> : (e.state?.activityLabel ?? "—")}
                {e.state?.simulated && <span className="ml-1.5 rounded bg-white/10 px-1 text-[9px] uppercase">sim</span>}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">{e.skills.slice(0, 4).map((s) => <Badge key={s.name}>{s.name}</Badge>)}</div>
            </Link>
          );
        })}
      </div>
    </AppShell>
  );
}
