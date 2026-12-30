import { grupoDe, SIN_CATEGORIA, type Grupo } from "./categorias";
import { DEVOLUCION } from "./ingresos";
import type { Fuente, TipoMovimiento } from "./tipos";

/** Lo mínimo de cada movimiento que necesita el dashboard. */
export interface FilaAnalisis {
  fecha: string;
  periodo: string;
  fuente: Fuente;
  tipo: TipoMovimiento;
  descripcion: string;
  comercio: string;
  montoArs: number;
  destino: "personal" | "compartido" | null;
  categoria: string | null;
  parteMia: number;
  /** Si es una cuota de tarjeta, en cuántas se compró. */
  cuotaTotal?: number | null;
  /** Grupo elegido en Reglas para su categoría; si falta, el que trae la app. */
  grupo?: Grupo;
}

export const grupoDeFila = (f: FilaAnalisis): Grupo => f.grupo ?? grupoDe(f.categoria ?? SIN_CATEGORIA);

export const FUENTES_ESPERADAS: Fuente[] = ["mercadopago", "santander", "macro"];
const ES_GASTO: TipoMovimiento[] = ["gasto", "reintegro", "impuesto"];

/** Lo que te toca de un gasto: todo si es personal, tu parte si es compartido. */
export const mio = (f: FilaAnalisis) => (f.montoArs * f.parteMia) / 100;

/** "juan ignacio rua" → "Juan Ignacio Rua" */
export const nombreVisible = (comercio: string) => comercio.replace(/(^|\s)\S/g, (l) => l.toUpperCase());

/**
 * Clave para detectar recurrentes. En tarjetas la primera palabra es la marca y el resto cambia
 * cada mes ("anthropic claud" / "anthropic claude sub"); en Mercado Pago el nombre completo (personas).
 */
const claveRecurrente = (f: FilaAnalisis) => (f.fuente === "mercadopago" ? f.comercio : f.comercio.split(" ")[0]);

export interface Mes {
  periodo: string;
  personal: number;
  compartidoMio: number;
  compartidoTotal: number;
  /** personal + tu parte de lo compartido */
  tuGasto: number;
  porGrupo: Record<Grupo, number>;
  /** Fuentes sin ningún movimiento ese mes: el total puede estar incompleto. */
  faltan: Fuente[];
  /** Reservas y dólares netos del mes (positivo = guardaste). */
  ahorro: number;
  /** Lo que entró (sueldo, ventas…), sin las devoluciones de deudas: esas ya se descontaron del gasto. */
  ingresos: number;
}

export interface Comparacion {
  actual: number;
  promedio: number | null;
  /** variación contra el promedio de los meses anteriores, en proporción (0.25 = +25 %) */
  variacion: number | null;
}

export interface CategoriaMes {
  categoria: string;
  grupo: Grupo;
  personal: number;
  compartidoMio: number;
  total: number;
  promedio: number | null;
}

export interface Recurrente {
  comercio: string;
  descripcion: string;
  categoria: string | null;
  /** promedio mensual de lo que te toca */
  mensual: number;
  meses: number;
  ultimo: string;
}

export interface Sugerencia {
  titulo: string;
  detalle: string;
  /** plata en juego por mes, para ordenar */
  impacto: number;
}

export interface Dashboard {
  meses: Mes[]; // del más viejo al más nuevo
  periodo: string;
  mes: Mes;
  total: Comparacion;
  grupos: Record<Grupo, Comparacion>;
  categorias: CategoriaMes[];
  comercios: { comercio: string; descripcion: string; total: number; veces: number }[];
  ultimos: FilaAnalisis[];
  recurrentes: Recurrente[];
  sugerencias: Sugerencia[];
}

const GRUPOS: Grupo[] = ["fijos", "esenciales", "gustos", "impuestos", "otros", "sin"];
const cero = () => Object.fromEntries(GRUPOS.map((g) => [g, 0])) as Record<Grupo, number>;
const promedio = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

function comparar(actual: number, anteriores: number[]): Comparacion {
  const p = promedio(anteriores);
  return { actual, promedio: p, variacion: p ? (actual - p) / Math.abs(p) : null };
}

export function resumirMeses(filas: FilaAnalisis[], esperadas: Fuente[]): Mes[] {
  const porPeriodo = new Map<string, FilaAnalisis[]>();
  for (const f of filas) porPeriodo.set(f.periodo, [...(porPeriodo.get(f.periodo) ?? []), f]);
  return [...porPeriodo.keys()].sort().map((periodo) => {
    const del = porPeriodo.get(periodo)!;
    const gastos = del.filter((f) => ES_GASTO.includes(f.tipo));
    const personal = gastos.filter((f) => f.destino !== "compartido").reduce((s, f) => s + f.montoArs, 0);
    const compartidas = gastos.filter((f) => f.destino === "compartido");
    const compartidoMio = compartidas.reduce((s, f) => s + mio(f), 0);
    const porGrupo = cero();
    for (const f of gastos) porGrupo[grupoDeFila(f)] += mio(f);
    const fuentes = new Set(del.map((f) => f.fuente));
    return {
      periodo,
      personal,
      compartidoMio,
      compartidoTotal: compartidas.reduce((s, f) => s + f.montoArs, 0),
      tuGasto: personal + compartidoMio,
      porGrupo,
      // si el mes se cargó a mano en la app, no falta nada; si se importó algún resumen, avisa de los otros
      faltan: [...fuentes].some((x) => esperadas.includes(x)) ? esperadas.filter((x) => !fuentes.has(x)) : [],
      ahorro: del.filter((f) => f.tipo === "ahorro").reduce((s, f) => s + f.montoArs, 0),
      ingresos: -del.filter((f) => f.tipo === "ingreso" && f.categoria !== DEVOLUCION).reduce((s, f) => s + f.montoArs, 0),
    };
  });
}

/** El mes a mostrar por defecto: el último que tiene todas las fuentes; si ninguno, el último. */
export function periodoPorDefecto(meses: Mes[]): string | null {
  const completos = meses.filter((m) => m.faltan.length === 0);
  return (completos.at(-1) ?? meses.at(-1))?.periodo ?? null;
}

/** Comercios que aparecen en al menos 2 de los últimos 4 meses con montos parecidos. */
function detectarRecurrentes(filas: FilaAnalisis[], periodo: string): Recurrente[] {
  const ultimos = [...new Set(filas.map((f) => f.periodo))].filter((p) => p <= periodo).sort().slice(-4);
  const porComercio = new Map<string, FilaAnalisis[]>();
  for (const f of filas) {
    if (f.tipo !== "gasto" || !ultimos.includes(f.periodo) || !f.comercio) continue;
    const k = claveRecurrente(f);
    porComercio.set(k, [...(porComercio.get(k) ?? []), f]);
  }
  const res: Recurrente[] = [];
  for (const [comercio, lista] of porComercio) {
    const porMes = new Map<string, number>();
    for (const f of lista) porMes.set(f.periodo, (porMes.get(f.periodo) ?? 0) + mio(f));
    if (porMes.size < 2) continue;
    const montos = [...porMes.values()];
    const media = montos.reduce((s, x) => s + x, 0) / montos.length;
    const desvio = Math.sqrt(montos.reduce((s, x) => s + (x - media) ** 2, 0) / montos.length);
    // montos parecidos mes a mes (variación de hasta 25 %) o categoría que ya es fija
    const fija = ["fijos"].includes(grupoDeFila(lista[0]));
    if (desvio / media > 0.25 && !fija) continue;
    const ultimo = lista.reduce((a, b) => (a.fecha > b.fecha ? a : b));
    res.push({ comercio, descripcion: nombreVisible(ultimo.comercio), categoria: ultimo.categoria, mensual: media, meses: porMes.size, ultimo: ultimo.fecha });
  }
  return res.sort((a, b) => b.mensual - a.mensual);
}

const plata = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
const pct = (n: number) => `${n > 0 ? "+" : ""}${Math.round(n * 100)} %`;

function sugerir(d: Omit<Dashboard, "sugerencias">, filasMes: FilaAnalisis[]): Sugerencia[] {
  const s: Sugerencia[] = [];

  // 1. Categorías que crecieron fuerte contra su promedio
  for (const c of d.categorias) {
    if (!c.promedio || c.promedio <= 0 || c.grupo === "impuestos" || c.grupo === "sin") continue;
    const dif = c.total - c.promedio;
    if (dif > 20000 && dif / c.promedio > 0.3) {
      s.push({
        titulo: `${c.categoria}: ${pct(dif / c.promedio)} contra tu promedio`,
        detalle: `Este mes ${plata(c.total)}; venías gastando ${plata(c.promedio)} por mes.`,
        impacto: dif,
      });
    }
  }

  // 2. Suscripciones: cuánto suman y cuánto le agregan los impuestos a servicios digitales
  const suscripciones = d.recurrentes.filter((r) => r.categoria === "Suscripciones");
  const percepcionesDigitales = filasMes
    .filter((f) => f.tipo === "impuesto" && /rg ?4240|iibb percep|5617/i.test(f.descripcion))
    .reduce((s2, f) => s2 + f.montoArs, 0);
  if (suscripciones.length) {
    const total = suscripciones.reduce((s2, r) => s2 + r.mensual, 0);
    s.push({
      titulo: `Suscripciones: ${plata(total + percepcionesDigitales)} por mes`,
      detalle:
        `${suscripciones.map((r) => r.descripcion).join(", ")}` +
        (percepcionesDigitales > 0 ? `, más ${plata(percepcionesDigitales)} de percepciones e IVA que la tarjeta les suma.` : ".") +
        " Revisá si usás todas.",
      impacto: total + percepcionesDigitales,
    });
  }

  // 3. Intereses: pagar el mínimo sale caro
  const intereses = filasMes.filter((f) => f.tipo === "impuesto" && /interes/i.test(f.descripcion)).reduce((s2, f) => s2 + f.montoArs, 0);
  if (intereses > 50) {
    s.push({
      titulo: `Pagaste ${plata(intereses)} de intereses de tarjeta`,
      detalle: "Aparecen cuando no se paga el total del resumen. Pagando el saldo completo se evitan.",
      impacto: intereses,
    });
  }

  // 4. Gustos por encima de lo habitual
  const g = d.grupos.gustos;
  if (g.promedio && g.variacion !== null && g.variacion > 0.2 && g.actual - g.promedio > 30000) {
    s.push({
      titulo: `Gustos: ${pct(g.variacion)} contra tu promedio`,
      detalle: `Salidas, delivery, ropa y demás sumaron ${plata(g.actual)} (promedio ${plata(g.promedio)}).`,
      impacto: g.actual - g.promedio,
    });
  }

  // 5. Delivery frecuente
  const delivery = filasMes.filter((f) => f.categoria === "Delivery" && f.tipo === "gasto");
  if (delivery.length >= 4) {
    const total = delivery.reduce((s2, f) => s2 + mio(f), 0);
    s.push({
      titulo: `${delivery.length} pedidos de comida o salidas a comer`,
      detalle: `Suman ${plata(total)}. Cortando la mitad ahorrás unos ${plata(total / 2)} por mes.`,
      impacto: total / 2,
    });
  }

  return s.sort((a, b) => b.impacto - a.impacto).slice(0, 5);
}

export function armarDashboard(filas: FilaAnalisis[], periodoPedido?: string, esperadas: Fuente[] = FUENTES_ESPERADAS): Dashboard | null {
  const meses = resumirMeses(filas, esperadas);
  const periodo = periodoPedido && meses.some((m) => m.periodo === periodoPedido) ? periodoPedido : periodoPorDefecto(meses);
  if (!periodo) return null;

  const i = meses.findIndex((m) => m.periodo === periodo);
  const mes = meses[i];
  // para comparar: hasta 3 meses anteriores, solo los completos
  const anteriores = meses.slice(0, i).filter((m) => m.faltan.length === 0).slice(-3);
  const filasMes = filas.filter((f) => f.periodo === periodo && ES_GASTO.includes(f.tipo));

  const porCategoria = new Map<string, CategoriaMes>();
  for (const f of filasMes) {
    const cat = f.categoria ?? SIN_CATEGORIA;
    const c = porCategoria.get(cat) ?? { categoria: cat, grupo: grupoDeFila(f), personal: 0, compartidoMio: 0, total: 0, promedio: null };
    if (f.destino === "compartido") c.compartidoMio += mio(f);
    else c.personal += f.montoArs;
    c.total += mio(f);
    porCategoria.set(cat, c);
  }
  for (const c of porCategoria.values()) {
    const previos = anteriores.map((m) =>
      filas.filter((f) => f.periodo === m.periodo && ES_GASTO.includes(f.tipo) && (f.categoria ?? SIN_CATEGORIA) === c.categoria).reduce((s, f) => s + mio(f), 0),
    );
    c.promedio = promedio(previos);
  }

  const porComercio = new Map<string, { comercio: string; descripcion: string; total: number; veces: number }>();
  for (const f of filasMes.filter((x) => x.tipo === "gasto")) {
    const c = porComercio.get(f.comercio) ?? { comercio: f.comercio, descripcion: nombreVisible(f.comercio), total: 0, veces: 0 };
    c.total += mio(f);
    c.veces++;
    porComercio.set(f.comercio, c);
  }

  const base = {
    meses,
    periodo,
    mes,
    total: comparar(mes.tuGasto, anteriores.map((m) => m.tuGasto)),
    grupos: Object.fromEntries(GRUPOS.map((g) => [g, comparar(mes.porGrupo[g], anteriores.map((m) => m.porGrupo[g]))])) as Record<Grupo, Comparacion>,
    categorias: [...porCategoria.values()].sort((a, b) => b.total - a.total),
    comercios: [...porComercio.values()].sort((a, b) => b.total - a.total).slice(0, 8),
    ultimos: filas.filter((f) => f.tipo === "gasto").sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 10),
    recurrentes: detectarRecurrentes(filas, periodo),
  };
  return { ...base, sugerencias: sugerir(base, filasMes) };
}
