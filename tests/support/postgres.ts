import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import postgres from "postgres";

const ROOT = resolve(import.meta.dirname, "../..");
export const MIGRATIONS = join(ROOT, "supabase/migrations");

/** Directory holding initdb/postgres: PG_BIN, then common Homebrew and Debian locations. */
export function findPostgresBin(): string {
  const candidates = [process.env.PG_BIN];
  for (const base of ["/opt/homebrew/opt", "/usr/local/opt", "/usr/lib/postgresql"]) {
    if (!existsSync(base)) continue;
    for (const entry of readdirSync(base).sort().reverse()) {
      if (base === "/usr/lib/postgresql" || entry.startsWith("postgresql"))
        candidates.push(join(base, entry, "bin"));
    }
  }
  const found = candidates.find((dir) => dir && existsSync(join(dir, "initdb")));
  if (!found) throw new Error("Postgres binaries not found. Install Postgres 14+ or set PG_BIN.");
  return found;
}

export function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => done(typeof address === "object" && address ? address.port : 0));
    });
  });
}

export function migrationFiles(): string[] {
  return readdirSync(MIGRATIONS)
    .filter((file) => file.endsWith(".sql"))
    .sort();
}

export type LocalDb = { url: string; port: number; bin: string; stop: () => Promise<void> };

/** Starts a throwaway Postgres in a temp directory. It never connects to a hosted database. */
export async function startPostgres(): Promise<LocalDb> {
  const bin = findPostgresBin();
  const dir = mkdtempSync(join(tmpdir(), "careerforge-pg-"));
  execFileSync(
    join(bin, "initdb"),
    ["-D", dir, "-U", "postgres", "-A", "trust", "-E", "UTF8", "--no-sync", "--locale=C"],
    { stdio: "ignore" },
  );
  const port = await freePort();
  const child: ChildProcess = spawn(
    join(bin, "postgres"),
    ["-D", dir, "-p", String(port), "-h", "127.0.0.1", "-k", "", "-F"],
    { stdio: "ignore", env: { ...process.env, LC_ALL: "C" } },
  );
  const url = `postgres://postgres@127.0.0.1:${port}/postgres`;
  const stop = async () => {
    if (child.exitCode === null) {
      const exited = new Promise((done) => child.once("exit", done));
      child.kill("SIGINT");
      await exited;
    }
    rmSync(dir, { recursive: true, force: true });
  };
  for (let attempt = 0; ; attempt++) {
    const sql = postgres(url, { max: 1, connect_timeout: 2, onnotice: () => {} });
    try {
      await sql`select 1`;
      await sql.end();
      return { url, port, bin, stop };
    } catch (error) {
      await sql.end({ timeout: 0 });
      if (attempt > 60) {
        await stop();
        throw error;
      }
      await new Promise((done) => setTimeout(done, 100));
    }
  }
}

export async function applySql(url: string, text: string) {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql.unsafe(text);
  } finally {
    await sql.end();
  }
}

export async function migrate(url: string, files = migrationFiles()) {
  for (const file of files) await applySql(url, readFileSync(join(MIGRATIONS, file), "utf8"));
}

export async function bootstrap(url: string) {
  await applySql(url, readFileSync(join(ROOT, "tests/support/bootstrap.sql"), "utf8"));
}
