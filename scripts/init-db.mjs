import postgres from "postgres";
import { readFile } from "node:fs/promises";

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required.");
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL, { ssl: "require", max: 1 });
try {
  const schema = await readFile(new URL("../db/schema.sql", import.meta.url), "utf8");
  const usernameMigration = await readFile(new URL("../db/migrations/001_username_password.sql", import.meta.url), "utf8");
  const libraryMigration = await readFile(new URL("../db/migrations/002_library_hierarchy.sql", import.meta.url), "utf8");
  await sql.unsafe(schema);
  await sql.unsafe(usernameMigration);
  await sql.unsafe(libraryMigration);
  console.log("iG Study database schema and migrations are ready.");
} catch (error) {
  console.error("Database initialization failed:", error);
  process.exitCode = 1;
} finally {
  await sql.end();
}
