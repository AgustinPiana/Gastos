import { ESQUEMA, MIGRACIONES } from "./esquema";
import { sembrarSiVacia } from "./semilla";

/**
 * Acceso a Postgres con dos motores y el mismo SQL:
 * - DATABASE_URL definida (Vercel): Neon serverless.
 * - Sin DATABASE_URL (local): PGlite, un Postgres embebido que guarda en datos/pglite.
 */
export interface Base {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

let base: Promise<Base> | null = null;

export function db(): Promise<Base> {
  base ??= conectar().catch((e) => {
    base = null;
    throw e;
  });
  return base;
}

async function conectar(): Promise<Base> {
  const url = process.env.DATABASE_URL;
  let b: Base;
  if (url) {
    const { neon } = await import("@neondatabase/serverless");
    const sql = neon(url);
    b = { query: async (q, p) => (await sql.query(q, p ?? [])) as never };
  } else {
    if (process.env.VERCEL) {
      throw new Error("Falta DATABASE_URL: conectá la base de Neon al proyecto en Vercel (Storage → Neon).");
    }
    const { PGlite } = await import("@electric-sql/pglite");
    const pg = new PGlite(process.env.LINGUINI_PGLITE_DIR ?? "./datos/pglite");
    b = { query: async (q, p) => (await pg.query(q, p ?? [])).rows as never };
  }
  for (const sentencia of ESQUEMA) await b.query(sentencia);
  await sembrarSiVacia(b);
  for (const m of MIGRACIONES) {
    const hecha = await b.query(`SELECT 1 FROM migraciones WHERE nombre = $1`, [m.nombre]);
    if ((hecha as unknown[]).length) continue;
    for (const sentencia of m.sentencias) await b.query(sentencia);
    await b.query(`INSERT INTO migraciones (nombre) VALUES ($1) ON CONFLICT DO NOTHING`, [m.nombre]);
  }
  return b;
}
