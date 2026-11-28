"""Build the initial lossless master checklist. Refuses to overwrite tracked progress."""
from pathlib import Path
import re, hashlib
root = Path(__file__).resolve().parents[2]
spec = root / 'docs/NEXXUS_MASTER_PROMPT.md'
text = spec.read_text()
out = root / 'docs/MASTER_IMPLEMENTATION_CHECKLIST.md'
parts = re.split(r'^# PHASE (\d+) — (.+)\n', text, flags=re.M)
assert len(parts[1::3]) == 94
if out.exists():
    raise SystemExit('Checklist exists; update evidence manually, never regenerate over progress.')
deps = {7:'4, 6',8:'7',9:'8',10:'9',11:'10',12:'6, 14',14:'5',16:'14, 15',17:'11, 14',26:'14, 17',34:'4, 35',35:'4',36:'35',37:'36',38:'35, 36',44:'35, 36',46:'44, 45, 47',47:'44',49:'44, 47, 50',50:'14, 35, 44',43:'44, 45, 46, 49, 50',51:'39, 43, 50, 54',52:'27, 50',67:'74, 79',69:'74, 79',86:'67, 69',88:'64, 65, 66',92:'83–90'}
partial = set([1,3,4,5,6,7,12,13,14,18,19,20,21,22,23,24,25,26,27,28,30,31,32,33,54,57,58,63,64,65,66,71,72,74,75,76,77,79,80,81,82,85,87,88,89,90,91,92,93,94])
rows=['# Master implementation checklist — 94 phases', '', 'Source: `docs/NEXXUS_MASTER_PROMPT.md`; SHA-256: `'+hashlib.sha256(text.encode()).hexdigest()+'`.', '', '2026-11-28 baseline. Every nonblank specification line is retained below. Unchecked means acceptance remains open, including existing partial implementations. Historical reports are evidence leads, not current proof. No whole phase is certified complete.', '', 'Dependencies below are implementation prerequisites; Stage A → B → C → D → E → F → G is the default, with independent work allowed when blocked. Tests: frontend baseline 31/31, API 45/45 (localhost permission required). Visual acceptance: pending fresh capture.', '']
status=['# Phase status — Living World (94 phases)','', 'Historical 76-section checkpoint preserved in `archive/PHASE_STATUS_v2_76-sections.md`. Full requirements: `MASTER_IMPLEMENTATION_CHECKLIST.md`.','', '| Phase | Requirement | Status | Dependencies |','|---|---|---|---|']
for i in range(1,len(parts),3):
    n,title,body=int(parts[i]),parts[i+1],parts[i+2]
    state='Partially implemented / acceptance pending' if n in partial else 'Not verified / remaining'
    if n in [8,9,10,11]: state='Blocked: Blender MCP unavailable; pilot not verified'
    rows += [f'## Phase {n} — {title}', '', f'- Status: {state}.',f'- Dependencies: {deps.get(n,"Stage prerequisites in Phase 93")}.','- Modified files this checkpoint: see `IMPLEMENTATION_PROGRESS.md`; no phase-wide completion claimed.','- Completed requirements: none certified at whole-phase level.','- Tests: baseline only unless explicitly recorded below.','- Visual verification: pending.','- Blockers: see `KNOWN_LIMITATIONS.md`; unimplemented work is not an infrastructure blocker.','- Next: inspect evidence, implement remaining items, test and capture acceptance.','', '### Requirements (verbatim nonblank lines)','']
    rows += ['- [ ] '+line for line in body.splitlines() if line.strip()]
    rows += ['']
    status += [f'| {n} | {title} | {state} | {deps.get(n,"Phase 93 stage order")} |']
out.write_text('\n'.join(rows)+'\n')
p=root/'docs/PHASE_STATUS.md'
archive=root/'docs/archive/PHASE_STATUS_v2_76-sections.md'
if not archive.exists(): archive.write_text(p.read_text())
p.write_text('\n'.join(status)+'\n')
print('Preserved all nonblank lines across 94 phases.')
