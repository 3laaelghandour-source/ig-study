import postgres from "postgres";

declare global {
  // eslint-disable-next-line no-var
  var igStudySql: ReturnType<typeof postgres> | undefined;
}

export function db() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured.");
  if (!globalThis.igStudySql) {
    globalThis.igStudySql = postgres(process.env.DATABASE_URL, {
      ssl: "require",
      max: 1,
      idle_timeout: 20,
      connect_timeout: 10,
      prepare: false
    });
  }
  return globalThis.igStudySql;
}
