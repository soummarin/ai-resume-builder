import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { startApp } from "./app";
import { startBackend } from "./backend";
import { ANON_KEY, APP_URL, BACKEND_URL, SERVICE_KEY } from "./ports";

const ROOT = resolve(import.meta.dirname, "../../..");
const OUTPUT = join(ROOT, "node_modules/.cache/e2e-build");

/** Stops the run if the bundle could reach a hosted Supabase project. */
function assertLocalBundle(dir: string) {
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.m?js$/.test(entry.name)) continue;
    const text = readFileSync(join(entry.parentPath, entry.name), "utf8");
    const hosted = text.match(/https:\/\/[a-z0-9]{20}\.supabase\.co/);
    if (hosted) throw new Error(`The E2E bundle points at ${hosted[0]}. Refusing to run.`);
  }
}

export default async function globalSetup() {
  const env = {
    SUPABASE_URL: BACKEND_URL,
    SUPABASE_PUBLISHABLE_KEY: ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: SERVICE_KEY,
    VITE_SUPABASE_URL: BACKEND_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: ANON_KEY,
    VITE_SUPABASE_PROJECT_ID: "e2e",
    AI_API_KEY: "e2e",
    AI_GATEWAY_URL: `${BACKEND_URL}/ai`,
    PUBLIC_APP_URL: APP_URL,
    SENTRY_DSN: "",
    VITE_SENTRY_DSN: "",
  };
  const build = () => {
    if (process.env.E2E_SKIP_BUILD && existsSync(OUTPUT)) return;
    execFileSync(join(ROOT, "node_modules/.bin/vite"), ["build"], {
      cwd: ROOT,
      stdio: ["ignore", "ignore", "inherit"],
      env: { ...process.env, ...env, BUILD_OUTPUT_DIR: OUTPUT },
    });
  };
  build();
  assertLocalBundle(OUTPUT);
  Object.assign(process.env, env);
  const backend = await startBackend();
  const app = await startApp(OUTPUT);
  process.env.E2E_DB_URL = backend.dbUrl;
  return async () => {
    app.stop();
    await backend.stop();
  };
}
