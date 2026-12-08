import reglasBase from "../../../config/reglas-base.json";
import { esCategoria } from "../categorias";
import type { Base } from "./index";

export interface ReglaSemilla {
  patron: string;
  coincidencia?: string;
  fuente?: string;
  destino: string;
  categoria?: string;
  /** nombre que se le pone al gasto */
  nombre?: string;
}

/**
 * Reglas iniciales: las genéricas del repo (config/reglas-base.json) y las personales,
 * que tienen nombres de personas y por eso viven fuera del repo: en la variable
 * LINGUINI_REGLAS_PERSONALES (JSON) en Vercel, o en datos/reglas-personales.json en local.
 */
export function reglasIniciales(personales: ReglaSemilla[] = []): ReglaSemilla[] {
  let desdeEntorno: ReglaSemilla[] = [];
  if (process.env.LINGUINI_REGLAS_PERSONALES) {
    try {
      desdeEntorno = JSON.parse(process.env.LINGUINI_REGLAS_PERSONALES);
    } catch {
      console.error("LINGUINI_REGLAS_PERSONALES no es un JSON válido: se ignora");
    }
  }
  return [...(reglasBase as ReglaSemilla[]), ...desdeEntorno, ...personales];
}

/** Inserta las reglas que falten. No pisa las existentes (las aprendidas mandan). */
export async function sembrarReglas(b: Base, reglas: ReglaSemilla[]): Promise<number> {
  let cargadas = 0;
  for (const r of reglas) {
    if (r.categoria && !esCategoria(r.categoria)) throw new Error(`Regla "${r.patron}": categoría desconocida "${r.categoria}"`);
    const filas = await b.query(
      `INSERT INTO reglas (patron, coincidencia, fuente, destino, categoria, origen, nombre)
       VALUES ($1, $2, $3, $4, $5, 'inicial', $6) ON CONFLICT DO NOTHING RETURNING id`,
      [r.patron, r.coincidencia ?? "contiene", r.fuente ?? null, r.destino, r.categoria ?? null, r.nombre ?? null],
    );
    cargadas += filas.length;
  }
  return cargadas;
}

/** Al conectar a una base sin reglas (recién creada), carga las iniciales. */
export async function sembrarSiVacia(b: Base): Promise<void> {
  const [{ n }] = await b.query<{ n: number }>(`SELECT count(*)::int AS n FROM reglas`);
  if (n === 0) await sembrarReglas(b, reglasIniciales());
}
