# Password reset, password change and sign-in recovery

## What users get

- **Sign-in page → "Forgot password?"**: the user enters their email.
  - The API always answers the same way, whether or not the account exists, so the page can't be used to find out which emails are registered.
  - For a real account it emails a link to `/reset-password?token=…`. The link is valid for `PASSWORD_RESET_TTL_MIN` minutes (default 30) and works once.
  - At most 3 links per account are issued per 15 minutes. On top of that, the per-IP auth rate limit applies (20 requests per 15 minutes).
- **Reset page:** sets the new password (10 characters minimum). This signs out every session of the account and invalidates every other reset link.
- **Settings → Security:**
  - Change password: the current password is required. Other devices are signed out, and the current tab gets a fresh session.
  - Change sign-in email: the current password is required, and the old address is notified.

Only a SHA-256 hash of each reset token is stored (`PasswordResetToken`). Every step is written to the audit log (`auth.password_reset_*`, `auth.password_changed`, `auth.email_changed`).

## Turning email on (server only)

Set these on the API (in `deploy/docker-compose.vps.yml` they are passed through from the server's env file):

```
SMTP_HOST=smtp.example.com
SMTP_PORT=587            # 465 with SMTP_SECURE=true
SMTP_SECURE=false        # false = STARTTLS required
SMTP_USER=…
SMTP_PASS=…              # never put this in the web app or the repo
MAIL_FROM="Nexxus Office <no-reply@your-domain>"
```

Any SMTP provider works. For example, a Gmail account with an app password: `smtp.gmail.com`, port 465, `SMTP_SECURE=true`.

Without `SMTP_HOST`:
- The API still answers normally, but no email is sent.
- Production logs only a warning, never the link.
- Development prints the whole email to the API log, so the flow can be tested locally.

The sign-in email must be a mailbox the user can read. Seeded accounts such as `dev@nexxus.local` can't receive mail; change them first (Settings → Security, or the CLI below).

## Emergency recovery (no working sign-in, no email)

An administrator with shell access to the server can set a user's email and password directly. The password is typed at a hidden prompt, so it never appears in shell history or the process list:

```
# Docker deployment
docker compose exec api node dist/cli/set-login.js --list          # which accounts exist
docker compose exec api node dist/cli/set-login.js --email <current-email> --new-email <real-email>
# only the password
docker compose exec api node dist/cli/set-login.js --email <current-email>
# only the email
docker compose exec api node dist/cli/set-login.js --email <current-email> --new-email <real-email> --keep-password
```

On the VPS the compose file and env file must be named explicitly:

```
cd /opt/nexxus/nexxus-ai-office
sudo docker compose -f deploy/docker-compose.vps.yml --env-file deploy/.env.prod exec api node dist/cli/set-login.js --list
sudo docker compose -f deploy/docker-compose.vps.yml --env-file deploy/.env.prod exec api node dist/cli/set-login.js --email <current-email> --new-email <real-email>
```

The command signs out every session of that user and records `auth.login_reset_cli` in the audit log.

## Deploying

The feature adds the migration `20261210000000_password_reset` (one new table, `PasswordResetToken`). The `migrate` service in the VPS compose file applies it with `prisma migrate deploy` before the API starts.

On the VPS, after the new source is in `/opt/nexxus/nexxus-ai-office`, run `deploy/scripts/redeploy-vps-office.sh` as root or as a member of the docker group. It:
- dumps the local database to `/opt/nexxus/backups/office-db/`;
- builds the images;
- runs the migration;
- restarts the services and checks that they answer.

Unlike `activate-vps-office.sh`, it leaves `deploy/.env.prod` unchanged.

Since Dec 2026 the database runs on the VPS itself. `deploy/scripts/move-db-from-prisma.sh` moved it off Prisma Postgres; see the comments in that script and in `deploy/docker-compose.vps.yml`.
