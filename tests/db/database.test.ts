import { readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  applySql,
  bootstrap,
  migrate,
  migrationFiles,
  startPostgres,
  type LocalDb,
} from "../support/postgres";

let db: LocalDb;
let sql: postgres.Sql;
let alice: string;
let bob: string;

type Role = "anon" | "authenticated";
/** Runs a query exactly as PostgREST would: SET ROLE plus the JWT claims of that user. */
function as<T>(role: Role, user: string | null, run: (tx: postgres.TransactionSql) => Promise<T>) {
  return sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: user, role })}, true)`;
    await tx.unsafe(`set local role ${role}`);
    return run(tx);
  }) as Promise<T>;
}
const asUser = <T>(user: string, run: (tx: postgres.TransactionSql) => Promise<T>) =>
  as("authenticated", user, run);

async function newUser(email: string) {
  const [row] = await sql`insert into auth.users (email) values (${email}) returning id`;
  return row.id as string;
}

beforeAll(async () => {
  db = await startPostgres();
  await bootstrap(db.url);
  await migrate(db.url);
  sql = postgres(db.url, { max: 20, onnotice: () => {} });
});
afterAll(async () => {
  await sql?.end();
  await db?.stop();
});
beforeEach(async () => {
  await sql`delete from auth.users`;
  await sql`update public.ai_limits set per_minute = 6, per_day = 60`;
  alice = await newUser("alice@test.local");
  bob = await newUser("bob@test.local");
});

async function seedEverything(user: string) {
  await asUser(user, async (tx) => {
    await tx`insert into documents (user_id, kind, title) values (${user}, 'resume', 'CV')`;
    await tx`insert into analyses (user_id, kind, title, score) values (${user}, 'ats', 'A', 50)`;
    await tx`insert into applications (user_id, company, role, status) values (${user}, 'Acme', 'Dev', 'assessment')`;
    await tx`insert into interview_sessions (user_id, role, focus) values (${user}, 'Dev', 'mixed')`;
    await tx`insert into portfolios (user_id, slug, full_name, email, is_published) values (${user}, ${"slug-" + user}, 'Name', 'private@test.local', true)`;
    await tx`select * from consume_ai_quota('ats')`;
    await tx`select track_event('ats_analyze', '{"score": 50}'::jsonb)`;
  });
}

const OWNED = [
  "documents",
  "analyses",
  "applications",
  "interview_sessions",
  "portfolios",
  "usage_counters",
  "analytics_events",
  "subscriptions",
] as const;

describe("isolation between users", () => {
  it.each(OWNED)("%s rows are visible to their owner only", async (table) => {
    await seedEverything(alice);
    const own = await asUser(alice, (tx) => tx`select user_id from ${tx(table)}`);
    const other = await asUser(bob, (tx) => tx`select user_id from ${tx(table)}`);
    expect(own.length).toBeGreaterThan(0);
    expect(other.filter((row) => row.user_id === alice)).toHaveLength(0);
  });

  it.each(["documents", "applications", "interview_sessions", "portfolios"])(
    "another user cannot update or delete %s",
    async (table) => {
      await seedEverything(alice);
      const updated = await asUser(
        bob,
        (tx) => tx`update ${tx(table)} set updated_at = now() where user_id = ${alice}`,
      );
      const deleted = await asUser(
        bob,
        (tx) => tx`delete from ${tx(table)} where user_id = ${alice}`,
      );
      expect([updated.count, deleted.count]).toEqual([0, 0]);
    },
  );

  it("rejects writing rows on behalf of another user", async () => {
    await expect(
      asUser(bob, (tx) => tx`insert into documents (user_id, kind) values (${alice}, 'resume')`),
    ).rejects.toThrow(/row-level security/);
    await seedEverything(alice);
    await expect(
      asUser(alice, (tx) => tx`update documents set user_id = ${bob} where user_id = ${alice}`),
    ).rejects.toThrow(/row-level security/);
  });

  it("keeps profiles private", async () => {
    const rows = await asUser(bob, (tx) => tx`select id from profiles`);
    expect(rows.map((row) => row.id)).toEqual([bob]);
  });

  it("users cannot upgrade their own plan or raise AI limits", async () => {
    await expect(
      asUser(alice, async (tx) => {
        const result = await tx`update subscriptions set plan = 'pro'`;
        if (result.count === 0) throw new Error("no rows");
      }),
    ).rejects.toThrow();
    await expect(asUser(alice, (tx) => tx`select * from ai_limits`)).rejects.toThrow(/permission/);
    await expect(asUser(alice, (tx) => tx`delete from ai_requests`)).rejects.toThrow(/permission/);
  });

  it("has row level security enabled on every public table", async () => {
    const rows = await sql`select relname from pg_class where relnamespace = 'public'::regnamespace
      and relkind = 'r' and not relrowsecurity`;
    expect(rows).toHaveLength(0);
  });
});

describe("published portfolios", () => {
  it("never expose the email to other accounts or to visitors", async () => {
    await seedEverything(alice);
    expect(await asUser(bob, (tx) => tx`select email from portfolios`)).toHaveLength(0);
    for (const column of ["email", "user_id"])
      await expect(
        as("anon", null, (tx) => tx`select ${tx(column)} from portfolios`),
      ).rejects.toThrow(/permission denied/);
  });

  it("still show the public columns to visitors and the email to the owner", async () => {
    await seedEverything(alice);
    const visible = await as(
      "anon",
      null,
      (tx) => tx`select full_name, headline, about, links, skills, projects, experience, theme
        from portfolios where slug = ${"slug-" + alice} and is_published`,
    );
    expect(visible).toHaveLength(1);
    const own = await asUser(alice, (tx) => tx`select email from portfolios`);
    expect(own[0].email).toBe("private@test.local");
  });

  it("start as drafts that visitors cannot see", async () => {
    await asUser(
      alice,
      (tx) => tx`insert into portfolios (user_id, slug, full_name) values (${alice}, 'd', 'N')`,
    );
    expect(await as("anon", null, (tx) => tx`select slug from portfolios`)).toHaveLength(0);
  });
});

describe("AI quota", () => {
  const consume = (user: string) =>
    asUser(user, async (tx) => (await tx`select * from consume_ai_quota('ats')`)[0]);

  it("lets exactly the limit through under parallel requests", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => consume(alice)));
    expect(results.filter((row) => row.allowed)).toHaveLength(6);
    const refused = results.find((row) => !row.allowed)!;
    expect(refused.retry_after_seconds).toBeGreaterThan(0);
    expect(refused.retry_after_seconds).toBeLessThanOrEqual(60);
    const [usage] = await sql`select count from usage_counters where user_id = ${alice}`;
    expect(usage.count).toBe(6);
  });

  it("is counted per user", async () => {
    await Promise.all(Array.from({ length: 6 }, () => consume(alice)));
    expect((await consume(alice)).allowed).toBe(false);
    expect((await consume(bob)).allowed).toBe(true);
  });

  it("enforces the daily limit and frees it after 24 hours", async () => {
    await sql`update ai_limits set per_day = 2`;
    await sql`insert into ai_requests (user_id, created_at) values
      (${alice}, now() - interval '5 hours'), (${alice}, now() - interval '4 hours')`;
    const refused = await consume(alice);
    expect(refused.allowed).toBe(false);
    expect(refused.retry_after_seconds).toBeGreaterThan(18 * 3600);
    await sql`update ai_requests set created_at = now() - interval '25 hours'`;
    expect((await consume(alice)).allowed).toBe(true);
  });

  it("refuses visitors and unknown features", async () => {
    await expect(
      as("anon", null, (tx) => tx`select * from consume_ai_quota('ats')`),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asUser(alice, (tx) => tx`select * from consume_ai_quota('free-stuff')`),
    ).rejects.toThrow(/unknown feature/);
  });
});

describe("analytics", () => {
  it("cannot be written directly", async () => {
    for (const role of ["anon", "authenticated"] as const)
      await expect(
        as(role, alice, (tx) => tx`insert into analytics_events (event) values ('x')`),
      ).rejects.toThrow(/permission denied/);
  });

  it("accepts only known events with small payloads", async () => {
    await expect(asUser(alice, (tx) => tx`select track_event('hack')`)).rejects.toThrow(/unknown/);
    await expect(
      asUser(
        alice,
        (tx) => tx`select track_event('ats_analyze', jsonb_build_object('a', repeat('x', 3000)))`,
      ),
    ).rejects.toThrow(/invalid properties/);
    await expect(as("anon", null, (tx) => tx`select track_event('ats_analyze')`)).rejects.toThrow(
      /permission denied/,
    );
  });

  it("stops recording above 60 events a minute", async () => {
    const rows = await asUser(
      alice,
      (tx) => tx`select track_event('ats_analyze') as ok from generate_series(1, 80)`,
    );
    expect(rows.filter((row) => row.ok).length).toBeLessThanOrEqual(60);
  });

  it("records the sign-up from the trigger", async () => {
    const rows = await sql`select event from analytics_events where user_id = ${alice}`;
    expect(rows.map((row) => row.event)).toEqual(["signup_completed"]);
  });
});

describe("account deletion", () => {
  it("removes every row that belongs to the account and nothing else", async () => {
    await seedEverything(alice);
    await seedEverything(bob);
    await sql`delete from auth.users where id = ${alice}`;
    const tables = await sql`select table_name, column_name from information_schema.columns
      where table_schema = 'public' and (column_name = 'user_id' or (table_name = 'profiles' and column_name = 'id'))`;
    expect(tables.length).toBeGreaterThanOrEqual(10);
    for (const { table_name, column_name } of tables) {
      const [row] = await sql`select
        count(*) filter (where ${sql(column_name)} = ${alice})::int as gone,
        count(*) filter (where ${sql(column_name)} = ${bob})::int as kept,
        count(*) filter (where ${sql(column_name)} is null)::int as orphaned
        from ${sql(table_name)}`;
      expect({ table_name, ...row }).toMatchObject({ gone: 0, orphaned: 0 });
      expect(row.kept, table_name).toBeGreaterThan(0);
    }
  });
});

describe("migrations", () => {
  it("apply on a database already migrated through the older migration tool", async () => {
    await sql`create database hosted`;
    const url = db.url.replace(/\/postgres$/, "/hosted");
    const files = migrationFiles();
    // Roles are cluster-wide and already exist.
    const boot = readFileSync("tests/support/bootstrap.sql", "utf8").replace(
      /DO \$\$ BEGIN[\s\S]*?END \$\$;/,
      "",
    );
    await applySql(url, boot);
    await migrate(
      url,
      files.filter((file) => file < "20261205"),
    );
    for (const file of ["0000_create_analyses", "0001_tracker_assessment_resume_version"])
      await applySql(
        url,
        readFileSync(join("tests/fixtures/hosted-history", `${file}.sql`), "utf8"),
      );
    const hosted = postgres(url, { max: 1, onnotice: () => {} });
    try {
      // An analysis whose owner is gone, as the missing foreign key allowed.
      await hosted`insert into analyses (user_id, kind) values (gen_random_uuid(), 'ats')`;
      const [user] =
        await hosted`insert into auth.users (email) values ('k@test.local') returning id`;
      await hosted`insert into analyses (user_id, kind) values (${user.id}, 'ats')`;
      await hosted`insert into portfolios (user_id, slug, full_name) values (${user.id}, 'live', 'K')`;
      await migrate(
        url,
        files.filter((file) => file >= "20261205"),
      );
      expect(await hosted`select user_id from analyses`).toEqual([{ user_id: user.id }]);
      expect((await hosted`select is_published from portfolios`)[0].is_published).toBe(true);

      // The documented rollback lets the previous app write again, without the email leak.
      await applySql(url, readFileSync("supabase/rollback/20261225_run_previous_app.sql", "utf8"));
      await hosted.begin(async (tx) => {
        await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: user.id })}, true)`;
        await tx`set local role authenticated`;
        await tx`insert into analytics_events (user_id, event) values (${user.id}, 'old_event')`;
        await tx`insert into portfolios (user_id, slug, full_name) values (${user.id}, 'new', 'K')`;
      });
      expect(await hosted`select is_published from portfolios where slug = 'new'`).toEqual([
        { is_published: true },
      ]);
      await expect(
        hosted.begin(async (tx) => {
          await tx`set local role anon`;
          await tx`select email from portfolios`;
        }),
      ).rejects.toThrow(/permission denied/);
    } finally {
      await hosted.end();
    }
  });
});
