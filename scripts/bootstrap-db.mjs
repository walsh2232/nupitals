// Emit a transaction for a new Supabase project. This script never opens a database connection.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const migrations = new URL("../drizzle/migrations/", import.meta.url);
const { entries } = JSON.parse(readFileSync(new URL("meta/_journal.json", migrations), "utf8"));
const statements = [`BEGIN;
DO $$
BEGIN
  IF to_regclass('public.weddings') IS NOT NULL OR to_regclass('drizzle.__drizzle_migrations') IS NOT NULL THEN
    RAISE EXCEPTION 'Use a fresh Supabase database for bootstrap';
  END IF;
END $$;
CREATE SCHEMA IF NOT EXISTS drizzle;
CREATE TABLE drizzle.__drizzle_migrations (id serial PRIMARY KEY, hash text NOT NULL, created_at bigint);`];

for (const { tag, when } of entries) {
  const source = readFileSync(new URL(`${tag}.sql`, migrations), "utf8");
  const hash = createHash("sha256").update(source).digest("hex");
  statements.push(source.trim(), `INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('${hash}', ${when});`);
}
statements.push("COMMIT;");
process.stdout.write(statements.join("\n\n") + "\n");
