import { execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { join, resolve } from "node:path";
import postgres from "postgres";
import { bootstrap, freePort, migrate, startPostgres } from "../../support/postgres";
import { answer } from "./ai";
import { BACKEND_PORT, JWT_SECRET, readJwt, signJwt } from "./ports";

const VERSION = "v16.8";
const BINARIES: Record<string, [file: string, sha256: string]> = {
  "darwin-arm64": [
    "macos-aarch64",
    "44d414776e6f3f2ee0082557e7bfbc63fbebe258431a6de6a71d4d010033bcad",
  ],
  "darwin-x64": [
    "macos-x86-64",
    "0fbb5c8aa4f39a531be85774ef29eaafa1b21c600f2262e234ffbfdb4b36a1e0",
  ],
  "linux-x64": [
    "linux-static-x86-64",
    "b71a3d14938c9539d04080d14ecfb21bf2ee010feb8f20261abd38eabcaf2fac",
  ],
  "linux-arm64": [
    "linux-static-aarch64",
    "1503b44f19e306e1419360db2c3ad2cf114f4b5bab64b269b87ed1e9b7ee3d38",
  ],
};

/** The same REST server Supabase runs, downloaded once and checked against a pinned hash. */
async function postgrestBinary(): Promise<string> {
  const entry = BINARIES[`${process.platform}-${process.arch}`];
  if (!entry) throw new Error(`No PostgREST build for ${process.platform}-${process.arch}`);
  const dir = resolve(import.meta.dirname, "../../../node_modules/.cache/postgrest", VERSION);
  const binary = join(dir, "postgrest");
  if (existsSync(binary)) return binary;
  console.log("Downloading PostgREST (11 MB, first run only)");
  const response = await fetch(
    `https://github.com/PostgREST/postgrest/releases/download/${VERSION}/postgrest-${VERSION}-${entry[0]}.tar.xz`,
    // Without a limit, a stalled download would hang the whole run silently.
    { signal: AbortSignal.timeout(300_000) },
  );
  if (!response.ok) throw new Error(`PostgREST download failed: ${response.status}`);
  const archive = Buffer.from(await response.arrayBuffer());
  if (createHash("sha256").update(archive).digest("hex") !== entry[1])
    throw new Error("PostgREST download does not match its pinned checksum");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "postgrest.tar.xz"), archive);
  execFileSync("tar", ["-xJf", "postgrest.tar.xz"], { cwd: dir });
  return binary;
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

type User = {
  id: string;
  email: string;
  password: string;
  confirmed_at: Date | null;
  raw_user_meta_data: Record<string, unknown>;
  created_at: Date;
};

/** Local Postgres and PostgREST, with small stand-ins for Supabase Auth and the AI gateway. */
export async function startBackend() {
  const [db, binary] = await Promise.all([startPostgres(), postgrestBinary()]);
  await bootstrap(db.url);
  await migrate(db.url);
  const sql = postgres(db.url, { max: 5, onnotice: () => {} });
  const restPort = await freePort();
  const rest = spawn(binary, [], {
    stdio: ["ignore", "ignore", "pipe"],
    env: {
      ...process.env,
      DYLD_LIBRARY_PATH: [
        join(db.bin, "../lib/postgresql@14"),
        join(db.bin, "../lib/postgresql"),
        join(db.bin, "../lib"),
      ].join(":"),
      PGRST_DB_URI: `postgres://authenticator@127.0.0.1:${db.port}/postgres`,
      PGRST_DB_SCHEMAS: "public",
      PGRST_DB_ANON_ROLE: "anon",
      PGRST_JWT_SECRET: JWT_SECRET,
      PGRST_SERVER_HOST: "127.0.0.1",
      PGRST_SERVER_PORT: String(restPort),
    },
  });
  let restLog = "";
  rest.stderr.on("data", (chunk: Buffer) => (restLog = (restLog + chunk).slice(-4000)));

  const sessions = new Map<string, { user: string; id: string; amr: object[] }>();
  const revoked = new Set<string>();
  const mail: { to: string; link: string }[] = [];

  const publicUser = (user: User) => ({
    id: user.id,
    aud: "authenticated",
    role: "authenticated",
    email: user.email,
    email_confirmed_at: user.confirmed_at,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: user.raw_user_meta_data,
    identities: [{ provider: "email" }],
    created_at: user.created_at,
  });
  const openSession = (user: User, previous?: { id: string; amr: object[] }) => {
    const now = Math.floor(Date.now() / 1000);
    const id = previous?.id ?? randomUUID();
    const amr = previous?.amr ?? [{ method: "password", timestamp: now }];
    const refresh = randomUUID();
    sessions.set(refresh, { user: user.id, id, amr });
    return {
      access_token: signJwt({
        sub: user.id,
        email: user.email,
        role: "authenticated",
        aud: "authenticated",
        session_id: id,
        amr,
        iat: now,
        exp: now + 3600,
      }),
      token_type: "bearer",
      expires_in: 3600,
      expires_at: now + 3600,
      refresh_token: refresh,
      user: publicUser(user),
    };
  };
  const byEmail = async (email: string) =>
    (await sql<User[]>`select * from auth.users where email = ${email.toLowerCase()}`)[0];
  const byId = async (id: string) =>
    (await sql<User[]>`select * from auth.users where id = ${id}`)[0];

  type Result = { status?: number; body?: unknown };
  const fail = (status: number, code: string, msg: string): Result => ({
    status,
    body: { code: status, error_code: code, msg },
  });

  async function auth(
    path: URL,
    method: string,
    body: Record<string, string>,
    token: string,
  ): Promise<Result> {
    const claims = readJwt(token);
    const send = (kind: string, user: User, redirect: string) => {
      const id = randomUUID();
      mail.push({
        to: user.email,
        link: `http://127.0.0.1:${BACKEND_PORT}/auth/v1/verify?token=${id}&type=${kind}&user=${user.id}&redirect_to=${encodeURIComponent(redirect)}`,
      });
    };
    const redirect = path.searchParams.get("redirect_to") ?? "";
    switch (`${method} ${path.pathname.replace("/auth/v1", "")}`) {
      case "POST /signup": {
        const existing = await byEmail(body.email);
        if (existing)
          return { body: { ...publicUser(existing), id: randomUUID(), identities: [] } };
        const [user] = await sql<User[]>`
          insert into auth.users (email, password, raw_user_meta_data)
          values (${body.email.toLowerCase()}, ${body.password}, ${sql.json((body.data ?? {}) as never)})
          returning *`;
        send("signup", user, redirect);
        return { body: publicUser(user) };
      }
      case "POST /resend": {
        const user = await byEmail(body.email);
        if (user) send("signup", user, redirect);
        return { body: {} };
      }
      case "POST /recover": {
        const user = await byEmail(body.email);
        if (user) send("recovery", user, redirect);
        return { body: {} };
      }
      case "POST /token": {
        if (path.searchParams.get("grant_type") === "refresh_token") {
          const session = sessions.get(body.refresh_token);
          const user = session && !revoked.has(session.id) ? await byId(session.user) : undefined;
          if (!session || !user)
            return fail(400, "refresh_token_not_found", "Invalid Refresh Token");
          sessions.delete(body.refresh_token);
          return { body: openSession(user, session) };
        }
        const user = await byEmail(body.email);
        if (!user || user.password !== body.password)
          return fail(400, "invalid_credentials", "Invalid login credentials");
        if (!user.confirmed_at) return fail(400, "email_not_confirmed", "Email not confirmed");
        return { body: openSession(user) };
      }
      case "GET /user":
      case "PUT /user": {
        const user =
          claims?.sub && !revoked.has(String(claims.session_id))
            ? await byId(String(claims.sub))
            : undefined;
        if (!user) return fail(403, "session_not_found", "Session not found");
        if (method === "PUT" && body.password) {
          if (body.password === user.password)
            return fail(
              422,
              "same_password",
              "New password should be different from the old password.",
            );
          await sql`update auth.users set password = ${body.password} where id = ${user.id}`;
        }
        return { body: publicUser(user) };
      }
      case "POST /logout": {
        const scope = path.searchParams.get("scope");
        for (const session of sessions.values()) {
          const own = session.id === claims?.session_id;
          if (session.user === claims?.sub && (scope === "global" || (scope === "others") !== own))
            revoked.add(session.id);
        }
        return { status: 204 };
      }
    }
    const admin = path.pathname.match(/^\/auth\/v1\/admin\/users\/([\w-]+)$/);
    if (admin && method === "DELETE") {
      if (claims?.role !== "service_role") return fail(403, "not_admin", "User not allowed");
      await sql`delete from auth.users where id = ${admin[1]}`;
      return { body: {} };
    }
    return fail(404, "not_found", `${method} ${path.pathname}`);
  }

  /** Emailed links work once, like the real ones. */
  const used = new Set<string>();
  async function verify(path: URL): Promise<string> {
    const target = path.searchParams.get("redirect_to")!;
    const token = path.searchParams.get("token")!;
    if (used.has(token)) return `${target}#error=access_denied&error_code=otp_expired`;
    used.add(token);
    const id = path.searchParams.get("user")!;
    await sql`update auth.users set confirmed_at = coalesce(confirmed_at, now()) where id = ${id}`;
    return sessionUrl(path, await byId(id), path.searchParams.get("type")!);
  }
  function sessionUrl(path: URL, user: User, type: string): string {
    const session = openSession(user);
    return `${path.searchParams.get("redirect_to")}#${new URLSearchParams({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_in: "3600",
      expires_at: String(session.expires_at),
      token_type: "bearer",
      type,
    })}`;
  }

  const server: Server = createServer((req, res) => {
    void (async () => {
      const path = new URL(req.url ?? "/", `http://127.0.0.1:${BACKEND_PORT}`);
      const cors = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*",
        "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      };
      if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
      const raw = await readBody(req);
      const json = (status: number, body: unknown) =>
        res
          .writeHead(status, { ...cors, "content-type": "application/json" })
          .end(body === undefined ? undefined : JSON.stringify(body));

      if (path.pathname === "/mail")
        return json(
          200,
          mail.filter((item) => item.to === path.searchParams.get("to")),
        );
      if (path.pathname === "/ai") {
        const { status, content } = answer(JSON.parse(raw.toString()));
        return json(status, { choices: [{ message: { content }, finish_reason: "stop" }] });
      }
      if (path.pathname === "/auth/v1/verify")
        return res.writeHead(303, { location: await verify(path) }).end();
      if (path.pathname === "/auth/v1/authorize") {
        // Stands in for the Google consent screen: signs in at once and returns to the app.
        const email = "google-user@example.test";
        const [user] = await sql<User[]>`
          insert into auth.users (email, confirmed_at) values (${email}, now())
          on conflict (email) do update set confirmed_at = now() returning *`;
        await sql`update profiles set onboarded_at = now() where id = ${user.id}`;
        return res.writeHead(303, { location: sessionUrl(path, user, "oauth") }).end();
      }
      if (path.pathname.startsWith("/auth/v1/")) {
        const token = (req.headers.authorization ?? "").replace("Bearer ", "");
        const body = raw.length ? (JSON.parse(raw.toString()) as Record<string, string>) : {};
        const result = await auth(path, req.method ?? "GET", body, token);
        return json(result.status ?? 200, result.body);
      }
      if (path.pathname.startsWith("/rest/v1/")) {
        const headers = new Headers();
        for (const name of ["authorization", "accept", "content-type", "prefer", "range"]) {
          const value = req.headers[name];
          if (typeof value === "string") headers.set(name, value);
        }
        const upstream = await fetch(
          `http://127.0.0.1:${restPort}${path.pathname.replace("/rest/v1", "")}${path.search}`,
          { method: req.method, headers, body: raw.length ? new Uint8Array(raw) : undefined },
        );
        const forward: Record<string, string> = { ...cors };
        for (const name of ["content-type", "content-range", "preference-applied"]) {
          const value = upstream.headers.get(name);
          if (value) forward[name] = value;
        }
        return res
          .writeHead(upstream.status, forward)
          .end(Buffer.from(await upstream.arrayBuffer()));
      }
      return json(404, { message: "not found" });
    })().catch((error: unknown) => {
      console.error("[e2e backend]", error);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    });
  });
  await new Promise<void>((done, reject) => {
    server.once("error", reject);
    server.listen(BACKEND_PORT, "127.0.0.1", done);
  });

  for (let attempt = 0; ; attempt++) {
    const up = await fetch(`http://127.0.0.1:${restPort}/`).then(
      (response) => response.ok,
      () => false,
    );
    if (up) break;
    if (attempt > 100 || rest.exitCode !== null)
      throw new Error(`PostgREST did not start:\n${restLog}`);
    await new Promise((done) => setTimeout(done, 100));
  }

  return {
    dbUrl: db.url,
    stop: async () => {
      server.closeAllConnections();
      server.close();
      rest.kill();
      await sql.end({ timeout: 1 });
      await db.stop();
    },
  };
}
