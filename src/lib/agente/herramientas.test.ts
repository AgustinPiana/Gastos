import { describe, expect, it } from "vitest";
import type { FilaAnalisis } from "../analisis";
import { ejecutar, nombreParaAgente, resolverCategorias, type Contexto } from "./herramientas";

const fila = (periodo: string, comercio: string, monto: number, categoria: string, extra: Partial<FilaAnalisis> = {}): FilaAnalisis => ({
  fecha: `${periodo}-10`, periodo, fuente: "mercadopago", tipo: "gasto", descripcion: `Pago ${comercio}`, comercio,
  montoArs: monto, destino: "personal", categoria, parteMia: 100, ...extra,
});

const ctx: Contexto = {
  otro: "Ailu",
  saldo: async () => ({ pesos: 1000, dolares: 0 }),
  filas: [
    fila("2026-10", "rappi", 20000, "Comida afuera y delivery"),
    fila("2026-10", "bar", 10000, "Salidas"),
    fila("2026-11", "rappi", 50000, "Comida afuera y delivery"),
    fila("2026-11", "rappi", 15000, "Comida afuera y delivery"),
    fila("2026-11", "cena", 40000, "Salidas", { destino: "compartido", parteMia: 50 }),
    fila("2026-11", "juan perez", 9000, "Salidas", { descripcion: "Transferencia enviada Juan Perez" }),
    fila("2026-11", "viaje", 300000, "Viajes", { tipo: "excluido" }),
  ],
};

describe("herramientas del agente", () => {
  it("entiende nombres aproximados de categorías", () => {
    expect(resolverCategorias(["delivery", "salidas"])).toEqual(["Comida afuera y delivery", "Salidas"]);
    expect(resolverCategorias([])).toBeNull();
  });

  it("no le pasa nombres de personas", () => {
    expect(nombreParaAgente(ctx.filas[5])).toBe("Transferencia a una persona");
    expect(nombreParaAgente(ctx.filas[0])).toBe("Rappi");
  });

  it("promedio por categoría con tu parte de lo compartido, sin lo que no cuenta", async () => {
    const r = (await ejecutar("gasto_por_categoria", { categorias: ["salidas", "delivery"] }, ctx)) as {
      categorias: { categoria: string; por_mes: Record<string, number>; promedio_mensual: number }[];
    };
    const salidas = r.categorias.find((c) => c.categoria === "Salidas")!;
    expect(salidas.por_mes).toEqual({ "2026-10": 10000, "2026-11": 29000 });
    expect(salidas.promedio_mensual).toBe(19500);
    expect(r.categorias.some((c) => c.categoria === "Viajes")).toBe(false);
  });

  it("el mes en curso no baja el promedio", async () => {
    const r = (await ejecutar("gasto_por_categoria", { categorias: ["salidas"] }, { ...ctx, mesEnCurso: "2026-11" })) as {
      categorias: { promedio_mensual: number }[]; nota?: string;
    };
    expect(r.categorias[0].promedio_mensual).toBe(10000);
    expect(r.nota).toContain("2026-11");
  });

  it("compara meses comercio por comercio", async () => {
    const r = (await ejecutar("comparar_meses", { mes: "2026-11", contra: "2026-10", categorias: ["delivery"] }, ctx)) as {
      total: Record<string, number>; comercios_que_mas_cambiaron: { comercio: string; diferencia: number }[];
    };
    expect(r.total).toEqual({ "2026-11": 65000, "2026-10": 20000 });
    expect(r.comercios_que_mas_cambiaron[0]).toMatchObject({ comercio: "Rappi", diferencia: 45000 });
  });

  it("lista los gastos del mes, los más grandes primero", async () => {
    const r = (await ejecutar("gastos_del_mes", { mes: "2026-11" }, ctx)) as { cantidad: number; gastos: { nombre: string; monto: number }[] };
    expect(r.cantidad).toBe(4);
    expect(r.gastos.map((g) => g.monto)).toEqual([50000, 20000, 15000, 9000]);
  });
});
