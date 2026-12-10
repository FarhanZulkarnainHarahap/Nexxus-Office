# NEXXUS OFFICE — PHASE-BASED EXECUTION DIRECTIVE

Read and follow `NEXXUS_AUTONOMOUS_MASTER_PROMPT.md` located in the root directory of this repository.

This Markdown file is the single source of truth for all implementation requirements.

## 1. Initial Execution

- Read and understand the master prompt.
- Inspect the existing repository.
- Identify completed, incomplete, and unimplemented features.
- Inspect the current implementation progress.
- Establish a baseline by running relevant existing tests.
- Create a sequential implementation plan based on the master prompt.
- Do not stop after planning. Begin actual implementation.

## 2. Mandatory Implementation Order

Execute the implementation in the following order:

- Phase 0 — Repository Audit and Baseline Verification.
- Phase 1 — Shared Agent Infrastructure.
- Phase 2 — Aiko Tanaka.
- Phase 3 — Rafael Moreno.
- Phase 4 — Kenji Sato.
- Phase 5 — Mira Hartono.
- Phase 6 — Dewi Lestari.
- Phase 7 — Elena Novak.
- Phase 8 — Omar Haddad.
- Phase 9 — Yuna Park.
- Phase 10 — Sofia Rahman.
- Phase 11 — Cross-Employee Integration.
- Phase 12 — Complete System Testing and Validation.

Derive all technical requirements and employee-specific capabilities from the original Markdown file.

Divide each employee phase into smaller sequential subphases according to its complexity and requirements.

For example:

- Phase 2.1
- Phase 2.2
- Phase 2.3
- Continue until Phase 2 is fully completed.

Only then proceed to Phase 3 and its respective subphases.

Do not implement multiple employees simultaneously.

## 3. Mandatory Workflow for Every Phase and Subphase

Before starting EVERY phase or subphase:

1. Open `NEXXUS_AUTONOMOUS_MASTER_PROMPT.md`.
2. Read the relevant original requirements.
3. Read the latest saved implementation progress.
4. Inspect the relevant existing source code.
5. Identify dependencies and acceptance criteria.
6. Create a concise implementation plan.
7. Implement the required functionality.
8. Run relevant tests.
9. Identify errors, bugs, and logical inconsistencies.
10. Investigate the root cause of failures.
11. Apply targeted repairs.
12. Rerun failed tests.
13. Perform regression testing.
14. Review the implementation against the original Markdown requirements.
15. Verify that the acceptance criteria are satisfied.
16. Update the implementation progress inside the same Markdown file.
17. Automatically proceed to the next unfinished subphase.

Repeat this workflow for every phase until the entire project is completed.

## 4. Phase Completion Gate

A phase or subphase must not be marked as completed unless:

- All applicable requirements have been implemented.
- Actual functionality is operational.
- Relevant tests have been executed successfully.
- Newly introduced errors have been resolved.
- Logical inconsistencies have been investigated.
- Existing functionality has not been broken.
- Security requirements have been satisfied.
- Acceptance criteria have been verified.
- Implementation progress has been recorded.

If validation fails, return to implementation, debugging, and repair.

Do not skip unfinished requirements.

Do not hide errors or fabricate successful test results.

Use bounded self-healing iterations and report genuine unresolved blockers.

## 5. Employee Completion Gate

Complete all subphases for the current employee before implementing the next employee.

Before declaring an employee completed:

- Reread the employee's complete requirements from the original Markdown file.
- Compare the requirements against the actual implementation.
- Verify all applicable capabilities and integrations.
- Run employee-specific end-to-end tests.
- Run regression tests.
- Repair discovered issues.
- Record actual validation results.
- Update the employee's completion status.

If a mandatory integration cannot be tested because credentials, hardware, or provider access are unavailable, mark it as BLOCKED or UNVERIFIED, not COMPLETED.

## 6. Continuous Autonomous Execution

Automatically continue from one phase to the next.

Do not wait for my confirmation after completing routine phases or subphases.

Do not stop merely to provide a progress report.

Do not repeatedly ask whether you should continue.

Only request human intervention when a genuine blocker requires:

- Missing essential information.
- API credentials.
- External account authorization.
- Additional spending approval.
- A consequential architectural decision.
- Authorization for destructive operations.

Do not push, deploy, reset databases, or delete user data without authorization.

## 7. Token Optimization

Minimize unnecessary token consumption without reducing implementation quality.

- Use the original Markdown file as persistent project memory.
- Do not repeatedly load the entire master prompt into the context window.
- Use targeted heading searches and line-range reading.
- Reread relevant requirements before every phase and subphase.
- Inspect only relevant source files.
- Reuse existing implementations and shared infrastructure.
- Avoid unnecessary code rewrites.
- Avoid repetitive explanations.
- Summarize excessive terminal output.
- Preserve important technical decisions.
- Do not repeat completed work.
- Do not rely solely on conversation history or compacted context.

Token optimization must not reduce the required real-time employee activity streaming and work commentary inside Nexxus Office.

## 8. Persistent Progress Tracking

Maintain a dedicated implementation progress section at the bottom of `NEXXUS_AUTONOMOUS_MASTER_PROMPT.md`.

Do not create additional master prompt or progress Markdown files.

Do not modify, remove, or replace the original requirements.

For every phase and subphase, record:

- Phase ID.
- Employee name.
- Phase objective.
- Status.
- Completed requirements.
- Pending requirements.
- Modified files.
- Actual tests executed.
- Actual test results.
- Errors discovered.
- Repairs performed.
- Architecture decisions.
- Unresolved blockers.
- Next action.

Supported statuses:

- PENDING
- IN_PROGRESS
- TESTING
- REPAIRING
- BLOCKED
- UNVERIFIED
- COMPLETED

Update the progress section immediately after completing each subphase, before starting the next one.

## 9. Context Compaction and Session Recovery

If the context window is compacted, the session is interrupted, or Codex is restarted:

1. Reopen `NEXXUS_AUTONOMOUS_MASTER_PROMPT.md`.
2. Read the saved implementation progress.
3. Identify the last verified checkpoint.
4. Identify the current employee and unfinished phase.
5. Reread the relevant original requirements.
6. Inspect the current repository state.
7. Verify previously recorded progress where necessary.
8. Resume from the unfinished subphase.

Do not restart the project from the beginning.

Do not repeat verified completed work.

Never forget or disregard the original Markdown requirements after context compaction.

## 10. Final Execution Directive

Begin immediately by reading `NEXXUS_AUTONOMOUS_MASTER_PROMPT.md`.

Identify the first unfinished phase and execute it.

Follow this continuous execution cycle:

READ MASTER PROMPT → CHECK PROGRESS → SELECT PHASE → PLAN → IMPLEMENT → TEST → DEBUG → REPAIR → RETEST → VALIDATE → SAVE PROGRESS → READ NEXT PHASE REQUIREMENTS → CONTINUE.

Complete one employee at a time, one phase at a time, and one subphase at a time.

Continue automatically until all nine employees and all applicable requirements in the original Markdown file have been implemented, tested, and verified, or a genuine blocker prevents further execution.

Do not merely explain what should be implemented.

Perform the actual implementation.