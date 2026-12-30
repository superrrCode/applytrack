import pg from "pg";

// One shared connection pool for the whole server.
export const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL ?? "postgresql://applytrack:applytrack@localhost:5432/applytrack",
});

export async function query<T extends pg.QueryResultRow = any>(text: string, params: unknown[] = []) {
  const result = await pool.query<T>(text, params);
  return result.rows;
}
