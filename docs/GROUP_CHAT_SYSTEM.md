# Group Chat System (phases 97–99, 111–112)

**Where:** sidebar → **Group Chat** (`web/src/app/chat/page.tsx`); API `api/src/modules/groups/groups.routes.ts`.

## Groups
Default groups are created idempotently, keyed on `(companyId, key)` with an upsert, the first time `GET /chat/groups` runs:

| key | name | members (role keys) |
|---|---|---|
| company | Nexxus Company Group | everyone |
| management | Management Team | ceo (Executive Assistant), project-manager, admin |
| development | Development Team | programmer, qa, designer |
| data-entry | Data Entry Team | data-entry, admin |
| design | Design Team | designer, interior-designer |
| coordination | Project Coordination | project-manager, ceo, researcher |
| general | General Discussion | everyone |

Restarts and re-seeding never duplicate groups (this is covered by a test). Custom and project groups can be created with `POST /chat/groups` and edited with `PATCH /chat/groups/:id`.

## Messages
- `GET /chat/groups/:id/messages?before=&q=` returns the newest 60 messages, oldest first. `q` is a case-insensitive search.
- `POST /chat/groups/:id/messages {content, replyToId?}`:
  1. The message is stored and broadcast (`group:message`).
  2. **Command?** The deterministic parser runs (see COMPANY_COMMAND_SYSTEM.md). A recognised command is executed for real, scoped to the group's members. The Executive Assistant then posts an **automated** acknowledgement with a link to the command (`commandId`). The UI renders the live per-employee tracker under it.
  3. **Otherwise**, only explicitly @mentioned employees (at most 2) get a **real** AI reply. This is a `group-reply` job on the chat queue (`workers/group.processor.ts`, provider call with group history). A failed provider call posts an honest failure message, never a fake reply. Announcements such as "@everyone selamat pagi" trigger **no** LLM calls.
- `POST /chat/groups/:id/messages/:mid/pin` toggles the pin. Pinned messages show in a strip above the conversation.

## UI
- Group list with the last message and an unread dot. Unread state is per browser: `stores/group-read.ts`, stored in localStorage.
- The member avatar strip; clicking an avatar inserts `@FirstName`.
- Search, reply (quoted), and pin.
- Badges: **CEO**, **automated**, **AI reply**.
- The right column holds the recall quick actions (scoped to the group, or to the whole company in company groups) and the recent command cards.
- Command cards offer **Show** (selects the employee in the office), **Cancel** and **Retry blocked**.

## Not done
- Attachments are disabled and labelled as such.
- Unread state is not synced across devices.
- Mentions are stored as JSON on the message; there is no `MessageMention` table.
