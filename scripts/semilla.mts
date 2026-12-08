/**
 * Carga las reglas iniciales que falten en la base local (o en la de DATABASE_URL):
 * config/reglas-base.json, LINGUINI_REGLAS_PERSONALES y datos/reglas-personales.json.
 * No pisa reglas existentes.   npm run semilla
 */
import { existsSync, readFileSync } from "node:fs";
import { db } from "../src/lib/db";
import { reglasIniciales, sembrarReglas, type ReglaSemilla } from "../src/lib/db/semilla";

const local = "datos/reglas-personales.json";
const personales: ReglaSemilla[] = existsSync(local) ? JSON.parse(readFileSync(local, "utf8")) : [];
const b = await db();
const cargadas = await sembrarReglas(b, reglasIniciales(personales));
const [{ total }] = await b.query<{ total: number }>(`SELECT count(*)::int AS total FROM reglas`);
console.log(`Reglas nuevas: ${cargadas}. Total en la base: ${total}.`);
process.exit(0);
