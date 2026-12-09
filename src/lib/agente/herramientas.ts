import { mio, nombreVisible, type FilaAnalisis } from "../analisis";
import { GRUPOS, grupoDe, LISTA_CATEGORIAS, SIN_CATEGORIA } from "../categorias";

/**
 * Herramientas del agente. Las cuentas las hace la app, no el modelo: el modelo elige qué pedir
 * y explica lo que vuelve. Todo es desde el lado de quien pregunta (lo suyo + su parte de lo compartido).
 *
 * Privacidad: a Gemini le llegan comercios, categorías y montos. Las transferencias a personas
 * van sin el nombre, y nunca van números de operación ni cuentas.
 */

type Esquema = { type: "OBJECT"; properties: Record<string, unknown>; required?: string[] };
export interface Herramienta {
  name: string;
  description: string;
  parameters?: Esquema;
}

const MES = { type: "STRING", description: "Mes en formato AAAA-MM, por ejemplo 2026-11" };
const CATEGORIAS = {
  type: "ARRAY", items: { type: "STRING" },
  description: `Categorías a mirar (vacío = todas). Las que existen: ${LISTA_CATEGORIAS.join(", ")}.`,
};

export const DECLARACIONES: Herramienta[] = [
  {
    name: "resumen_por_mes",
    description: "Total gastado por mes (lo personal más tu parte de lo compartido), con el desglose por grupo (fijos, esenciales, gustos, impuestos, otros, sin categoría). Sirve para ver tendencias y promedios generales.",
  },
  {
    name: "gasto_por_categoria",
    description: "Cuánto se gastó en cada categoría, mes por mes, con el promedio mensual del rango. Usala para promedios de una categoría o para ver en qué categorías subió o bajó el gasto.",
    parameters: { type: "OBJECT", properties: { categorias: CATEGORIAS, desde: MES, hasta: MES } },
  },
  {
    name: "comparar_meses",
    description: "Compara dos meses comercio por comercio (monto y cantidad de compras en cada uno). Usala para explicar POR QUÉ subió o bajó un gasto: qué comercios aparecieron, cuáles crecieron.",
    parameters: { type: "OBJECT", properties: { mes: MES, contra: { ...MES, description: "Mes con el que comparar (AAAA-MM)" }, categorias: CATEGORIAS }, required: ["mes", "contra"] },
  },
  {
    name: "gastos_del_mes",
    description: "Lista los gastos de un mes (fecha, nombre, categoría, monto que te toca, si es compartido), los más grandes primero. Se puede filtrar por categorías o por texto.",
    parameters: {
      type: "OBJECT",
      properties: { mes: MES, categorias: CATEGORIAS, buscar: { type: "STRING", description: "Texto a buscar en el nombre del comercio" }, limite: { type: "INTEGER", description: "Máximo de filas (hasta 40)" } },
      required: ["mes"],
    },
  },
  {
    name: "saldo_con_pareja",
    description: "Cuánto se deben entre los dos en lo compartido, hoy.",
  },
];

const ES_GASTO = new Set(["gasto", "reintegro", "impuesto"]);
const redondo = (n: number) => Math.round(n);
const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Nombre que ve el modelo: sin nombres de personas. */
export function nombreParaAgente(f: FilaAnalisis): string {
  if (/^transferencia/i.test(f.descripcion)) return "Transferencia a una persona";
  if (f.fuente === "manual") return f.descripcion;
  return nombreVisible(f.comercio) || f.descripcion;
}

/** Acepta nombres aproximados ("delivery", "salidas") y devuelve las categorías reales. */
export function resolverCategorias(pedidas: unknown): string[] | null {
  if (!Array.isArray(pedidas) || pedidas.length === 0) return null;
  const todas = [...LISTA_CATEGORIAS];
  const res = new Set<string>();
  for (const p of pedidas) {
    const q = sinAcentos(String(p));
    for (const c of todas) if (sinAcentos(c) === q || sinAcentos(c).includes(q) || q.includes(sinAcentos(c))) res.add(c);
  }
  return [...res];
}

const categoriaDe = (f: FilaAnalisis) => f.categoria ?? SIN_CATEGORIA;
const esMes = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}$/.test(v);

export interface Contexto {
  filas: FilaAnalisis[];
  /** saldo desde quien pregunta: positivo = el otro le debe */
  saldo: () => Promise<{ pesos: number; dolares: number }>;
  otro: string;
  /** AAAA-MM del mes en curso: no entra en los promedios */
  mesEnCurso?: string;
}

export async function ejecutar(nombre: string, args: Record<string, unknown>, ctx: Contexto): Promise<unknown> {
  const gastos = ctx.filas.filter((f) => ES_GASTO.has(f.tipo));
  const meses = [...new Set(gastos.map((f) => f.periodo))].sort();
  const cats = resolverCategorias(args.categorias);
  const enCats = (f: FilaAnalisis) => !cats || cats.includes(categoriaDe(f));

  switch (nombre) {
    case "resumen_por_mes":
      return meses.map((mes) => {
        const del = gastos.filter((f) => f.periodo === mes);
        const porGrupo: Record<string, number> = {};
        for (const f of del) {
          const g = GRUPOS[grupoDe(f.categoria)];
          porGrupo[g] = redondo((porGrupo[g] ?? 0) + mio(f));
        }
        return {
          mes,
          total: redondo(del.reduce((s, f) => s + mio(f), 0)),
          personal: redondo(del.filter((f) => f.destino !== "compartido").reduce((s, f) => s + mio(f), 0)),
          tu_parte_de_lo_compartido: redondo(del.filter((f) => f.destino === "compartido").reduce((s, f) => s + mio(f), 0)),
          por_grupo: porGrupo,
        };
      });

    case "gasto_por_categoria": {
      const rango = meses.filter((m) => (!esMes(args.desde) || m >= args.desde) && (!esMes(args.hasta) || m <= args.hasta));
      // el mes en curso se muestra pero no baja el promedio (salvo que sea el único)
      const completos = rango.length > 1 ? rango.filter((m) => m !== ctx.mesEnCurso) : rango;
      const porCat = new Map<string, Record<string, number>>();
      for (const f of gastos) {
        if (!rango.includes(f.periodo) || !enCats(f)) continue;
        const c = categoriaDe(f);
        const fila = porCat.get(c) ?? Object.fromEntries(rango.map((m) => [m, 0]));
        fila[f.periodo] = redondo(fila[f.periodo] + mio(f));
        porCat.set(c, fila);
      }
      return {
        meses: rango,
        nota: completos.length < rango.length ? `El promedio es de los meses completos; ${ctx.mesEnCurso} está en curso.` : undefined,
        categorias: [...porCat.entries()]
          .map(([categoria, porMes]) => {
            const total = completos.reduce((s, m) => s + porMes[m], 0);
            return { categoria, por_mes: porMes, promedio_mensual: completos.length ? redondo(total / completos.length) : 0 };
          })
          .sort((a, b) => b.promedio_mensual - a.promedio_mensual),
      };
    }

    case "comparar_meses": {
      if (!esMes(args.mes) || !esMes(args.contra)) return { error: "Faltan los meses (AAAA-MM)" };
      const tabla = new Map<string, { monto: [number, number]; compras: [number, number] }>();
      for (const f of gastos) {
        if ((f.periodo !== args.mes && f.periodo !== args.contra) || !enCats(f)) continue;
        const i = f.periodo === args.mes ? 0 : 1;
        const n = nombreParaAgente(f);
        const t = tabla.get(n) ?? { monto: [0, 0], compras: [0, 0] };
        t.monto[i] += mio(f);
        t.compras[i] += 1;
        tabla.set(n, t);
      }
      const filas = [...tabla.entries()].map(([comercio, t]) => ({
        comercio,
        [args.mes as string]: { monto: redondo(t.monto[0]), compras: t.compras[0] },
        [args.contra as string]: { monto: redondo(t.monto[1]), compras: t.compras[1] },
        diferencia: redondo(t.monto[0] - t.monto[1]),
      }));
      const total = (i: 0 | 1) => redondo([...tabla.values()].reduce((s, t) => s + t.monto[i], 0));
      return {
        categorias: cats ?? "todas",
        total: { [args.mes]: total(0), [args.contra]: total(1) },
        comercios_que_mas_cambiaron: filas.sort((a, b) => Math.abs(b.diferencia) - Math.abs(a.diferencia)).slice(0, 15),
      };
    }

    case "gastos_del_mes": {
      if (!esMes(args.mes)) return { error: "Falta el mes (AAAA-MM)" };
      const q = typeof args.buscar === "string" ? sinAcentos(args.buscar) : "";
      const del = gastos.filter((f) => f.periodo === args.mes && enCats(f) && (!q || sinAcentos(nombreParaAgente(f)).includes(q)));
      const limite = Math.min(40, Math.max(1, Number(args.limite) || 25));
      return {
        cantidad: del.length,
        total: redondo(del.reduce((s, f) => s + mio(f), 0)),
        gastos: del
          .sort((a, b) => mio(b) - mio(a))
          .slice(0, limite)
          .map((f) => ({ fecha: f.fecha, nombre: nombreParaAgente(f), categoria: categoriaDe(f), monto: redondo(mio(f)), compartido: f.destino === "compartido" })),
      };
    }

    case "saldo_con_pareja": {
      const s = await ctx.saldo();
      return {
        pesos: s.pesos, dolares: s.dolares,
        explicacion: s.pesos > 0 ? `${ctx.otro} te debe` : s.pesos < 0 ? `le debés a ${ctx.otro}` : "están a mano",
      };
    }

    default:
      return { error: `No existe la herramienta ${nombre}` };
  }
}
