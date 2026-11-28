# Public viewer (guest mode)

Visitors who open the home page without a session see the **3D office and its people read-only**. Every other menu, dock panel and character action is locked (padlock) and leads to sign-in. Build Mode cannot be entered, and other pages still redirect to `/login`.

- **Enable:** set `PUBLIC_VIEW_COMPANY_ID=<company id>` on the API; that company's default office is shown. When it is unset, the public view is off and returns 404.
- **API (no login, GET only):** `/public/office`, `/public/office/layout`, `/public/furniture`, `/public/employees`.
  - Employees come back without instructions or personality.
  - The task ID is masked as `"hidden"` and `currentTask` is null. Viewers can see *that* someone is working, never on what.
  - Everything else still returns 401 without a token. Covered by `api/tests/public-view.test.ts`.
- **Web:** `AuthGate allowGuest` (home only). `useGuest()` switches the office queries to `/public/*` and locks the sidebar, the dock (only Employees stays usable), the character menu (Focus camera only), Add floor and Build Mode.
- Guests have no socket connection; employee states are polled every 20 s.
