/**
 * Local-only Postgres tagged-template adapter for integration tests.
 * Not imported by production Neon path (see getSql in db.ts).
 */
import type { NeonQueryFunction } from "@neondatabase/serverless";
import pg from "pg";

type Sql = NeonQueryFunction<false, false>;

export function createPgTaggedSql(connectionString: string): Sql {
  const pool = new pg.Pool({ connectionString });
  const sql = (async (strings: TemplateStringsArray, ...values: unknown[]) => {
    let text = "";
    const params: unknown[] = [];
    for (let i = 0; i < strings.length; i++) {
      text += strings[i];
      if (i < values.length) {
        params.push(values[i]);
        text += `$${params.length}`;
      }
    }
    const result = await pool.query(text, params);
    return result.rows;
  }) as Sql;
  return sql;
}
