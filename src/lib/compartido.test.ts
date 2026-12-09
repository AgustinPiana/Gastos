import { beforeAll, describe, expect, it } from "vitest";
import type { MovimientoConfirmado } from "./repositorio";
import { calcularSaldo } from "./saldo";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});

const mov = (id: string, extra: Partial<MovimientoConfirmado> = {}): MovimientoConfirmado => ({
  id, fuente: "mercadopago", fecha: "2026-11-05", periodo: "2026-11", descripcion: id, comercio: id,
  monto: 1000, moneda: "ARS", montoArs: 1000, cuota: null, tipo: "gasto", referencia: id, archivo: "a.csv",
  destino: "personal", categoria: "Sin categoría", pagadoPor: "yo", parteMia: 100, ...extra,
});

describe("cuenta compartida y correcciones (PGlite en memoria)", () => {
  it("el saldamos manual se cae cuando llega la transferencia real", async () => {
    const repo = await import("./repositorio");
    await repo.guardarMovimientos([
      mov("carniceria", { destino: "compartido", categoria: "Alimentos", parteMia: 50, monto: 8000, montoArs: 8000 }),
      mov("manual:1", { fuente: "manual", fecha: "2026-11-20", tipo: "pago_pareja", monto: -4000, montoArs: -4000, destino: null, categoria: null }),
    ]);
    expect(calcularSaldo(await repo.filasDeSaldo()).ars).toBe(0);

    const real = mov("mp:99", { fecha: "2026-11-24", tipo: "pago_pareja", monto: -4000, montoArs: -4000, destino: null, categoria: null });
    await repo.guardarMovimientos([real]);
    expect(await repo.quitarPagosManualesRepetidos([real])).toBe(1);
    expect(calcularSaldo(await repo.filasDeSaldo()).ars).toBe(0);
    expect(await repo.quitarPagosManualesRepetidos([real])).toBe(0);
  });

  it("la planilla se reemplaza al reimportar y no entra en el dashboard", async () => {
    const repo = await import("./repositorio");
    const p = (i: number) => mov(`planilla:2026:${i}`, { fuente: "planilla", destino: "compartido", parteMia: 50, fecha: "2026-10-01", periodo: "2026-10" });
    expect(await repo.reemplazarPlanilla([p(1), p(2)])).toBe(2);
    expect(await repo.reemplazarPlanilla([p(1)])).toBe(1);
    expect(await repo.hayPlanilla()).toBe(true);
    const ids = (await repo.movimientosParaAnalisis()).map((f) => f.comercio);
    expect(ids.some((c) => c.startsWith("planilla"))).toBe(false);
  });

  it("corrige, lista y aplica reglas a lo guardado", async () => {
    const repo = await import("./repositorio");
    await repo.guardarMovimientos([
      mov("pampas carnes", { id: "s:1", fuente: "santander" }),
      mov("pampas carnes", { id: "m:1" }),
      mov("otra cosa", { id: "m:2" }),
    ]);
    const n = await repo.aplicarReglaAGuardados({ patron: "Pampas", coincidencia: "contiene", fuente: "santander", destino: "compartido", categoria: "Alimentos", origen: "aprendida" });
    expect(n).toBe(1);
    const [s1] = await repo.listarMovimientos({ texto: "pampas", destino: "compartido" });
    expect(s1).toMatchObject({ id: "s:1", destino: "compartido", categoria: "Alimentos", parteMia: 50 });

    await repo.actualizarMovimiento("m:2", { destino: "compartido", parteMia: 0, categoria: "Regalos" });
    expect((await repo.listarMovimientos({ texto: "otra" }))[0]).toMatchObject({ destino: "compartido", parteMia: 0, categoria: "Regalos" });

    expect(await repo.quitarMovimientoManual("m:2")).toBe(false); // lo importado no se borra
    expect((await repo.listarMovimientos({ soloSinCategoria: true })).map((m) => m.id)).toContain("m:1");
  });

  it("recategorizar después: cambia la categoría de los iguales sin tocarles el destino", async () => {
    const repo = await import("./repositorio");
    await repo.guardarMovimientos([
      mov("tuenti", { id: "t:1" }),
      mov("tuenti", { id: "t:2", destino: "compartido", parteMia: 50 }),
    ]);
    expect(await repo.contarSinCategoria()).toBeGreaterThanOrEqual(2);
    const n = await repo.aplicarReglaAGuardados({ patron: "tuenti", coincidencia: "contiene", fuente: null, destino: "preguntar", categoria: "Tuenti", origen: "aprendida" });
    expect(n).toBe(2);
    const filas = await repo.listarMovimientos({ texto: "tuenti" });
    expect(filas.map((f) => [f.id, f.categoria, f.destino, f.parteMia]).sort()).toEqual([
      ["t:1", "Tuenti", "personal", 100],
      ["t:2", "Tuenti", "compartido", 50],
    ]);
  });
});
