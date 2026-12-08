import { beforeAll, describe, expect, it } from "vitest";
import { gastoManual, plataManual } from "./manual";
import { calcularSaldo } from "./saldo";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});

const base = { fecha: "2026-12-10", descripcion: "x", monto: 1000, categoria: "Alimentos" };

describe("carga a mano desde cada lado", () => {
  it("gasto compartido que pagó la pareja, mitad: el titular le debe 500", () => {
    const m = gastoManual("pareja", { ...base, compartido: true, pagoYo: true, reparto: "mitad" });
    expect(m).toMatchObject({ destino: "compartido", pagadoPor: "pareja", parteMia: 50, de: "pareja" });
  });

  it("'todo mío' desde la pareja deja al titular en 0 %", () => {
    expect(gastoManual("pareja", { ...base, compartido: true, pagoYo: false, reparto: "mio" })).toMatchObject({ pagadoPor: "yo", parteMia: 0 });
    expect(gastoManual("yo", { ...base, compartido: true, pagoYo: false, reparto: "mio" })).toMatchObject({ pagadoPor: "pareja", parteMia: 100 });
  });

  it("pagado por quien carga y todo suyo es personal de esa persona", () => {
    expect(gastoManual("pareja", { ...base, compartido: true, pagoYo: true, reparto: "mio" })).toMatchObject({ destino: "personal", de: "pareja" });
    expect(gastoManual("pareja", { ...base, compartido: false, pagoYo: true, reparto: "mitad" })).toMatchObject({ destino: "personal", de: "pareja", parteMia: 100 });
  });

  it("préstamos: el signo sale del lado del titular", () => {
    expect(plataManual("yo", { fecha: base.fecha, monto: 5000, motivo: "prestamo", nota: "", diYo: true }).montoArs).toBe(5000);
    expect(plataManual("pareja", { fecha: base.fecha, monto: 5000, motivo: "prestamo", nota: "", diYo: true }).montoArs).toBe(-5000);
    expect(plataManual("pareja", { fecha: base.fecha, monto: 2000, motivo: "devolucion", nota: "cine", diYo: false })).toMatchObject({ montoArs: 2000, descripcion: "Devolución: cine" });
  });
});

describe("cada uno ve lo suyo (PGlite en memoria)", () => {
  it("personales separados, compartido para los dos, saldo coherente", async () => {
    const repo = await import("./repositorio");
    await repo.guardarMovimientos([
      gastoManual("yo", { ...base, descripcion: "nafta", compartido: false, pagoYo: true, reparto: "mitad" }),
      gastoManual("pareja", { ...base, descripcion: "peluqueria", compartido: false, pagoYo: true, reparto: "mitad" }),
      gastoManual("pareja", { ...base, descripcion: "super", monto: 4000, compartido: true, pagoYo: true, reparto: "mitad" }),
      plataManual("yo", { fecha: base.fecha, monto: 1500, motivo: "prestamo", nota: "", diYo: true }),
    ]);

    const mios = await repo.gastosPersonales("yo", "2026-12", false);
    const suyos = await repo.gastosPersonales("pareja", "2026-12", false);
    expect(mios.map((f) => f.descripcion)).toEqual(["nafta"]);
    expect(suyos.map((f) => f.descripcion)).toEqual(["peluqueria"]);

    const suyosConCompartido = await repo.gastosPersonales("pareja", "2026-12", true);
    expect(suyosConCompartido.find((f) => f.descripcion === "super")?.monto).toBe(2000);

    // dashboard: el titular no ve la peluquería; la pareja no ve la nafta
    const dashYo = await repo.movimientosParaAnalisis("yo");
    const dashElla = await repo.movimientosParaAnalisis("pareja");
    expect(dashYo.map((f) => f.descripcion).sort()).toEqual(["nafta", "super"]);
    expect(dashElla.map((f) => f.descripcion).sort()).toEqual(["peluqueria", "super"]);
    expect(dashElla.find((f) => f.descripcion === "super")?.parteMia).toBe(50);

    // el titular debe 2000 del super, pero le prestó 1500: le debe 500 a su pareja
    expect(calcularSaldo(await repo.filasDeSaldo()).ars).toBe(-500);

    // la lista de movimientos del titular no muestra lo personal de la pareja
    expect((await repo.listarMovimientos({})).some((m) => m.descripcion === "peluqueria")).toBe(false);
  });

  it("permisos: la pareja no toca lo importado del titular ni borra lo personal ajeno", async () => {
    const repo = await import("./repositorio");
    await repo.guardarMovimientos([
      { ...gastoManual("yo", { ...base, descripcion: "importado", compartido: false, pagoYo: true, reparto: "mitad" }), id: "mp:1", fuente: "mercadopago" },
      { ...gastoManual("yo", { ...base, descripcion: "solo mio", compartido: false, pagoYo: true, reparto: "mitad" }), id: "manual:mio" },
    ]);
    expect(await repo.puedeEditar("pareja", "mp:1")).toBe(false);
    expect(await repo.puedeEditar("yo", "mp:1")).toBe(true);
    expect(await repo.quitarManualDe("pareja", "manual:mio")).toBe(false);
    expect(await repo.quitarManualDe("yo", "manual:mio")).toBe(true);
  });

  it("lo cargado a mano no se duplica al importar el resumen", async () => {
    const repo = await import("./repositorio");
    await repo.guardarMovimientos([gastoManual("yo", { ...base, descripcion: "zapatillas", monto: 89999, compartido: false, pagoYo: true, reparto: "mitad" })]);
    const r = await repo.yaCargadosAMano([
      { id: "santander:1", fecha: "2026-12-14", montoArs: 89999 },
      { id: "santander:2", fecha: "2026-12-14", montoArs: 89999 }, // el segundo igual no: ya se usó
      { id: "santander:3", fecha: "2026-12-30", montoArs: 1000 },
    ]);
    expect([...r]).toEqual(["santander:1"]);
  });
});
