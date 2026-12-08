import { beforeAll, describe, expect, it } from "vitest";
import type { MovimientoConfirmado } from "./repositorio";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});

const mov = (id: string, extra: Partial<MovimientoConfirmado> = {}): MovimientoConfirmado => ({
  id, fuente: "mercadopago", fecha: "2026-11-05", periodo: "2026-11", descripcion: id, comercio: id,
  monto: 1000, moneda: "ARS", montoArs: 1000, cuota: null, tipo: "gasto", referencia: id, archivo: "a.csv",
  destino: "personal", categoria: "Otros", pagadoPor: "yo", parteMia: 100, ...extra,
});

describe("repositorio (PGlite en memoria)", () => {
  it("guarda, no duplica y suma por mes", async () => {
    const repo = await import("./repositorio");
    const lote = [
      mov("a"),
      mov("b", { destino: "compartido", categoria: "Alimentos", parteMia: 50, montoArs: 3000, monto: 3000 }),
      mov("c", { tipo: "ahorro", destino: null, categoria: null, montoArs: 50000, monto: 50000 }),
      mov("d", { moneda: "USD", monto: 20, montoArs: 32080, cambio: { tc: 1604, estimado: true } }),
    ];
    expect(await repo.guardarMovimientos(lote)).toEqual({ nuevos: 4, repetidos: 0 });
    expect(await repo.guardarMovimientos(lote)).toEqual({ nuevos: 0, repetidos: 4 });
    expect([...(await repo.idsExistentes(["a", "zz"]))]).toEqual(["a"]);

    const [nov] = await repo.totalesPorMes();
    expect(nov).toMatchObject({ periodo: "2026-11", personal: 33080, compartido: 3000, compartidoMio: 1500, movimientos: 3 });
  });

  it("una regla corregida reemplaza a la anterior", async () => {
    const repo = await import("./repositorio");
    await repo.guardarReglas([{ patron: "coto", coincidencia: "contiene", fuente: null, destino: "preguntar", categoria: "Alimentos", origen: "inicial" }]);
    await repo.guardarReglas([{ patron: "coto", coincidencia: "contiene", fuente: null, destino: "compartido", categoria: "Alimentos", origen: "aprendida" }]);
    const reglas = await repo.obtenerReglas();
    expect(reglas.filter((r) => r.patron === "coto")).toMatchObject([{ destino: "compartido", origen: "aprendida" }]);
  });
});
