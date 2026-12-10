/**
 * Emergency sign-in recovery for an administrator with shell access to the server (no email needed):
 * sets a user's sign-in email and/or password, revokes all of their sessions and reset links, and
 * writes an audit entry. The password is typed at a hidden prompt (never passed on the command line,
 * so it doesn't land in shell history or the process list).
 *
 *   node dist/cli/set-login.js --list                       (show every account: role, name, email)
 *   node dist/cli/set-login.js --email <current-email> [--new-email <email>] [--keep-password]
 *   npx tsx src/cli/set-login.ts --email <current-email> ...        (development)
 *
 * In the Docker deployment: docker compose exec api node dist/cli/set-login.js --email …
 */
import readline from "node:readline";
import argon2 from "argon2";
import { prisma } from "../lib/prisma.js";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
}

/**
 * Hidden prompts on one readline interface: typed characters aren't echoed on a terminal, and piped
 * input (one answer per line) is buffered by the async iterator so no line is lost between questions.
 */
function prompter() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) });
  const r = rl as unknown as { _writeToOutput: (s: string) => void };
  let muted = false;
  const write = r._writeToOutput.bind(rl);
  r._writeToOutput = (str: string) => {
    if (!muted) write(str);
  };
  const lines = rl[Symbol.asyncIterator]();
  return {
    async ask(question: string) {
      process.stdout.write(question);
      muted = true;
      const { value } = await lines.next();
      muted = false;
      process.stdout.write("\n");
      return typeof value === "string" ? value : "";
    },
    close: () => rl.close(),
  };
}

async function listUsers() {
  const users = await prisma.user.findMany({ select: { email: true, name: true, role: true, createdAt: true }, orderBy: { createdAt: "asc" } });
  if (!users.length) console.log("No accounts.");
  for (const u of users) console.log(`${u.role.padEnd(8)} ${u.email}  (${u.name})`);
}

async function main() {
  if (process.argv.includes("--list")) return listUsers();
  const current = arg("email")?.trim().toLowerCase();
  const newEmail = arg("new-email")?.trim().toLowerCase();
  const keepPassword = process.argv.includes("--keep-password");
  if (!current) throw new Error("Usage: set-login --list | --email <current-email> [--new-email <email>] [--keep-password]");
  if (keepPassword && !newEmail) throw new Error("Nothing to change: give --new-email, or drop --keep-password to set a password");
  if (newEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) throw new Error(`Not a valid email: ${newEmail}`);

  const user = await prisma.user.findUnique({ where: { email: current } });
  if (!user) throw new Error(`No user with email ${current}`);
  if (newEmail && newEmail !== current && (await prisma.user.findUnique({ where: { email: newEmail } }))) throw new Error(`${newEmail} already belongs to another account`);
  console.log(`User: ${user.name} (${user.role}) <${user.email}>`);

  let passwordHash: string | undefined;
  if (!keepPassword) {
    const prompt = prompter();
    try {
      const p1 = await prompt.ask("New password (min 10 characters): ");
      if (p1.length < 10 || p1.length > 200) throw new Error("Password must be 10–200 characters");
      const p2 = await prompt.ask("Repeat the new password: ");
      if (p1 !== p2) throw new Error("Passwords don't match");
      passwordHash = await argon2.hash(p1, { type: argon2.argon2id });
    } finally {
      prompt.close();
    }
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { ...(newEmail ? { email: newEmail } : {}), ...(passwordHash ? { passwordHash } : {}) } }),
    prisma.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: now } }),
    prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: now } }),
    prisma.auditLog.create({ data: { userId: user.id, action: "auth.login_reset_cli", data: { emailChanged: Boolean(newEmail), passwordChanged: Boolean(passwordHash) } } }),
  ]);
  console.log(`Done. Sign in as ${newEmail ?? current}${passwordHash ? " with the new password" : ""}; all existing sessions were signed out.`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
