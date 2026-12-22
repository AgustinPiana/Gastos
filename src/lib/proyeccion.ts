import type { Fuente } from "./tipos";
import { mio, resumirMeses, type FilaAnalisis } from "./analisis";
import { sumarMeses, type MesCuotas } from "./cuotas";
import { DEVOLUCION } from "./ingresos";

/**
 * Proyección de los próximos meses, en pesos de hoy (sin inflación):
 *   lo que entra − gastos habituales (sin cuotas) − cuotas que ya se deben = lo que queda.
 * Las cuotas van aparte porque se sabe cuánto son y cuándo terminan; por eso se sacan del promedio.
 */
export interface Ajustes {
  /** Lo que esperás que entre por mes (null = se calcula). */
  ingreso: number | null;
  /** Gasto habitual por mes, sin cuotas (null = se calcula). */
  gasto: number | null;
  /** Sumar medio sueldo en junio y diciembre. */
  aguinaldo: boolean;
}

export interface MesProyectado {
  periodo: string;
  ingreso: number;
  /** Cuánto de ese ingreso es aguinaldo. */
  aguinaldo: number;
  habituales: number;
  cuotas: number;
  queda: number;
}

export interface Proyeccion {
  meses: MesProyectado[];
  /** null: no hay sueldo cargado ni puesto a mano, así que no se puede saber cuánto queda. */
  ingreso: { sueldo: number; otros: number; aMano: boolean } | null;
  gasto: { monto: number; aMano: boolean; /** meses que se promediaron */ meses: string[]; incompletos: boolean };
  /** Suma de lo que queda en todos los meses. */
  total: number;
}

const suma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
/** El del medio (el más bajo de los dos si son pares): un mes con aguinaldo no infla el sueldo. */
const habitual = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)] ?? 0;

export function proyectar({ filas, esperadas, cuotas, montosCargados = [], ajustes, hoy, cuantos = 6 }: {
  filas: FilaAnalisis[];
  esperadas: Fuente[];
  /** Cuotas pendientes de quien mira. */
  cuotas: MesCuotas[];
  /** Montos de las cuotas cargadas a mano: si además se anotó el pago como gasto, no se cuenta dos veces. */
  montosCargados?: number[];
  ajustes: Ajustes;
  /** Mes en curso, AAAA-MM. */
  hoy: string;
  cuantos?: number;
}): Proyeccion {
  // ── gasto habitual: promedio de los últimos 3 meses cerrados, si se puede con todos los resúmenes
  const cerrados = resumirMeses(filas.filter((f) => f.periodo < hoy), esperadas).filter((m) => m.tuGasto > 0);
  const completos = cerrados.filter((m) => m.faltan.length === 0);
  const usados = (completos.length ? completos : cerrados).slice(-3).map((m) => m.periodo);
  const esCuota = (f: FilaAnalisis) =>
    (f.cuotaTotal ?? 0) > 1 || (f.fuente === "manual" && montosCargados.some((m) => Math.abs(m - f.montoArs) < 1));
  const sinCuotas = suma(filas
    .filter((f) => usados.includes(f.periodo) && ["gasto", "reintegro", "impuesto"].includes(f.tipo) && !esCuota(f))
    .map(mio));
  const calculado = usados.length ? Math.max(0, sinCuotas / usados.length) : 0;
  const gasto = ajustes.gasto ?? calculado;

  // ── lo que entra: el sueldo habitual más el promedio de lo demás que tenga categoría
  const entra = filas.filter((f) => f.tipo === "ingreso" && f.periodo <= hoy && f.categoria && f.categoria !== DEVOLUCION);
  const porMes = new Map<string, number>();
  for (const f of entra.filter((x) => x.categoria === "Sueldo")) porMes.set(f.periodo, (porMes.get(f.periodo) ?? 0) - f.montoArs);
  const sueldos = [...porMes].filter(([p]) => p >= sumarMeses(hoy, -3)).sort(([a], [b]) => a.localeCompare(b)).slice(-3).map(([, m]) => m);
  const tresMeses = [1, 2, 3].map((n) => sumarMeses(hoy, -n));
  const otros = suma(entra.filter((f) => f.categoria !== "Sueldo" && tresMeses.includes(f.periodo)).map((f) => -f.montoArs)) / 3;
  const ingreso = ajustes.ingreso !== null
    ? { sueldo: ajustes.ingreso, otros: 0, aMano: true }
    : sueldos.length ? { sueldo: habitual(sueldos), otros, aMano: false } : null;

  const cuotasDe = new Map(cuotas.map((m) => [m.periodo, m.tuParte]));
  const meses = Array.from({ length: cuantos }, (_, i): MesProyectado => {
    const periodo = sumarMeses(hoy, i + 1);
    const aguinaldo = ajustes.aguinaldo && ingreso && ["06", "12"].includes(periodo.slice(5)) ? ingreso.sueldo / 2 : 0;
    const entraMes = ingreso ? ingreso.sueldo + ingreso.otros + aguinaldo : 0;
    const c = cuotasDe.get(periodo) ?? 0;
    return { periodo, ingreso: entraMes, aguinaldo, habituales: gasto, cuotas: c, queda: entraMes - gasto - c };
  });
  return {
    meses, ingreso,
    gasto: { monto: gasto, aMano: ajustes.gasto !== null, meses: usados, incompletos: !completos.length && usados.length > 0 },
    total: suma(meses.map((m) => m.queda)),
  };
}
