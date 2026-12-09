import { beforeAll, describe, expect, it } from "vitest";
import { gastoManual } from "./manual";
import { calcularSaldo } from "./saldo";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});

const base = { fecha: "2026-12-12", monto: 300000, categoria: "Viajes", pagoYo: true, reparto: "mitad" as const };

describe("gastos que no cuentan (PGlite en memoria)", () => {
  it("un gasto sacado no suma en Personales ni en el saldo, y se puede volver a contar", async () => {
    const repo = await import("./repositorio");
    await repo.guardarMovimientos([
      { ...gastoManual("yo", { ...base, descripcion: "cabaña con amigos", compartido: false }), id: "santander:viaje", fuente: "santander" },
      { ...gastoManual("yo", { ...base, descripcion: "nafta del viaje", monto: 40000, compartido: true }), id: "mp:nafta", fuente: "mercadopago" },
      { ...gastoManual("yo", { ...base, descripcion: "almuerzo", monto: 9000, compartido: false }), id: "mp:almuerzo", fuente: "mercadopago" },
    ]);
    const saldoAntes = calcularSaldo(await repo.filasDeSaldo()).ars;
    expect(saldoAntes).toBe(20000);

    await repo.actualizarMovimiento("santander:viaje", { cuenta: false });
    await repo.actualizarMovimiento("mp:nafta", { cuenta: false });

    const cuentan = await repo.gastosPersonales("yo", "2026-12", true);
    expect(cuentan.map((f) => f.id)).toEqual(["mp:almuerzo"]);
    const sacados = await repo.gastosPersonales("yo", "2026-12", false, true);
    expect(sacados.map((f) => f.id).sort()).toEqual(["mp:nafta", "santander:viaje"]);
    expect(calcularSaldo(await repo.filasDeSaldo()).ars).toBe(0);
    expect((await repo.movimientosParaAnalisis("yo")).find((f) => f.descripcion === "cabaña con amigos")?.tipo).toBe("excluido");

    // sacarlo dos veces no pierde el tipo original
    await repo.actualizarMovimiento("santander:viaje", { cuenta: false });
    await repo.actualizarMovimiento("santander:viaje", { cuenta: true });
    await repo.actualizarMovimiento("mp:nafta", { cuenta: true });
    expect((await repo.gastosPersonales("yo", "2026-12", true)).map((f) => f.id).sort()).toEqual(["mp:almuerzo", "mp:nafta", "santander:viaje"]);
    expect(calcularSaldo(await repo.filasDeSaldo()).ars).toBe(saldoAntes);
  });
});
