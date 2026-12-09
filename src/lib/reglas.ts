import { SIN_CATEGORIA, type Categoria } from "./categorias";
import { normalizarComercio } from "./formato";
import type { Fuente, Movimiento } from "./tipos";

export type Destino = "personal" | "compartido";

/**
 * Una regla dice: "si el comercio contiene (o es) X, va a tal destino y tal categoría".
 * Las reglas viven en la base y se editan desde la app; las nuevas se aprenden en la validación.
 */
export interface Regla {
  id: number;
  patron: string; // se compara contra el comercio normalizado
  coincidencia: "contiene" | "exacto";
  /** Solo para movimientos de esta fuente; null = todas. */
  fuente: Fuente | null;
  /**
   * "preguntar": a veces es compartido y a veces no; la validación lo deja marcado para decidir.
   * "libre": la regla solo pone la categoría; personal o compartido lo decidís en cada gasto (por defecto, personal).
   */
  destino: Destino | "preguntar" | "libre";
  categoria: Categoria | null;
  origen: "inicial" | "aprendida";
  /** Nombre que se le pone al gasto (por ejemplo, "EBANX S.A." → "Uber"); null = el del resumen. */
  nombre?: string | null;
}

export interface Clasificacion {
  destino: Destino;
  categoria: Categoria;
  /** Hay que decidir a mano: no hubo regla, o la regla dice "preguntar". */
  revisar: boolean;
  reglaId: number | null;
  /** nombre propio que pone la regla */
  nombre?: string | null;
}

const especificidad = (r: Regla) => (r.coincidencia === "exacto" ? 1000 : 0) + r.patron.length + (r.fuente ? 500 : 0);

export function reglaQueAplica(m: Pick<Movimiento, "comercio" | "fuente">, reglas: Regla[]): Regla | null {
  const candidatas = reglas.filter((r) => {
    if (r.fuente && r.fuente !== m.fuente) return false;
    const patron = normalizarComercio(r.patron);
    return r.coincidencia === "exacto" ? m.comercio === patron : m.comercio.includes(patron);
  });
  // La más específica gana: exacta, de una fuente puntual, o con el patrón más largo.
  return candidatas.sort((a, b) => especificidad(b) - especificidad(a))[0] ?? null;
}

/** "Preguntar siempre": va a preguntar y sin categoría. Ese comercio no se aprende nunca. */
export const noSeAprende = (r: Pick<Regla, "destino" | "categoria"> | null) => r !== null && r.destino === "preguntar" && !r.categoria;

/** Clasificación propuesta para un movimiento. Solo tiene sentido para gastos, reintegros e impuestos. */
export function clasificar(m: Movimiento, reglas: Regla[]): Clasificacion {
  if (m.tipo === "impuesto") {
    return { destino: "personal", categoria: "Impuestos y comisiones", revisar: false, reglaId: null };
  }
  const regla = reglaQueAplica(m, reglas);
  if (!regla) return { destino: "personal", categoria: SIN_CATEGORIA, revisar: true, reglaId: null };
  return {
    destino: regla.destino === "preguntar" || regla.destino === "libre" ? "personal" : regla.destino,
    categoria: regla.categoria ?? SIN_CATEGORIA,
    revisar: regla.destino === "preguntar" || !regla.categoria,
    reglaId: regla.id,
    nombre: regla.nombre ?? null,
  };
}
