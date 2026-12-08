// Sets the owner's password: hashes it and writes POCKET_PASSWORD_HASH.
//
//   pnpm auth:set-password                      prompt, update apps/web/.env.local
//   pnpm auth:set-password --file <path>        prompt, update that env file
//   pnpm auth:set-password --print              prompt, print the line only
//
// With stdin not a terminal, the password is its first line (no confirmation).
// The value is written double-quoted with each `$` escaped, the one form both
// Next.js (.env.local) and `docker compose --env-file` (.env.production) read
// back literally. Restart the web server afterwards.
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

// Imported by URL: Node runs this file with type stripping, which needs the `.ts` extension.
type PasswordModule = typeof import("../src/server/auth/password");
const { hashPassword } = (await import(
  new URL("../src/server/auth/password.ts", import.meta.url).href
)) as PasswordModule;

const VAR = "POCKET_PASSWORD_HASH";

function fail(message: string): never {
  process.stderr.write(`auth:set-password: ${message}\n`);
  process.exit(1);
}

function promptHidden(question: string): Promise<string> {
  // Prompts go to stderr so `--print` output can be piped.
  const { stdin, stderr } = process;
  stderr.write(question);
  stdin.setRawMode(true);
  stdin.setEncoding("utf8");
  stdin.resume();
  return new Promise((done) => {
    let value = "";
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n" || ch === "\u0004") {
          finish();
          return done(value);
        }
        if (ch === "\u0003") {
          finish();
          process.exit(130);
        }
        if (ch === "\u007f" || ch === "\b") value = value.slice(0, -1);
        else value += ch;
      }
    };
    const finish = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stderr.write("\n");
    };
    stdin.on("data", onData);
  });
}

async function readPassword(): Promise<string> {
  if (!process.stdin.isTTY) {
    let input = "";
    for await (const chunk of process.stdin) input += chunk;
    return input.split(/\r?\n/)[0] ?? "";
  }
  const first = await promptHidden("New password: ");
  if (!first) fail("the password is empty");
  const again = await promptHidden("Same password again: ");
  if (first !== again) fail("the two passwords differ; nothing changed");
  return first;
}

/** `KEY="value"` with `$`, `"` and `\` escaped. */
function envLine(hash: string): string {
  return `${VAR}="${hash.replace(/[\\"$]/g, (c) => `\\${c}`)}"`;
}

function writeEnvFile(path: string, line: string): void {
  const existing = existsSync(path) ? readFileSync(path, "utf8") : "";
  const pattern = new RegExp(`^${VAR}=.*$`, "m");
  const next = pattern.test(existing)
    ? existing.replace(pattern, line)
    : `${existing}${existing && !existing.endsWith("\n") ? "\n" : ""}${line}\n`;
  writeFileSync(path, next, { mode: 0o600 });
  chmodSync(path, 0o600);
}

const { values } = parseArgs({
  options: {
    file: { type: "string" },
    print: { type: "boolean", default: false },
  },
});

const password = await readPassword();
if (!password) fail("the password is empty");
const line = envLine(await hashPassword(password));

if (values.print) {
  process.stdout.write(`${line}\n`);
} else {
  // Relative paths are relative to where `pnpm` was run, not apps/web.
  const target = values.file
    ? resolve(process.env.INIT_CWD ?? process.cwd(), values.file)
    : fileURLToPath(new URL("../.env.local", import.meta.url));
  writeEnvFile(target, line);
  process.stdout.write(
    `${VAR} updated in ${target}. Restart the web server to use it.\n`,
  );
}
