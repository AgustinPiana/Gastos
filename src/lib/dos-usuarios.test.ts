import { beforeAll, describe, expect, it } from "vitest";
import { alLadoDelTitular, esDeResumenDe, idSegun } from "./importacion";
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

  it("permisos: la pareja no toca lo personal del titular, importado o no", async () => {
    const repo = await import("./repositorio");
    await repo.guardarMovimientos([
      { ...gastoManual("yo", { ...base, descripcion: "importado", compartido: false, pagoYo: true, reparto: "mitad" }), id: "mp:1", fuente: "mercadopago" },
      { ...gastoManual("yo", { ...base, descripcion: "solo mio", compartido: false, pagoYo: true, reparto: "mitad" }), id: "manual:mio" },
    ]);
    expect(await repo.puedeEditar("pareja", "mp:1")).toBe(false);
    expect(await repo.puedeEditar("yo", "mp:1")).toBe(true);
    expect(await repo.borrarMovimiento("pareja", "manual:mio")).toBe(false);
    expect(await repo.borrarMovimiento("yo", "manual:mio")).toBe(true);
  });

  it("lo cargado a mano no se duplica al importar el resumen", async () => {
    const repo = await import("./repositorio");
    await repo.guardarMovimientos([gastoManual("yo", { ...base, descripcion: "zapatillas", monto: 89999, compartido: false, pagoYo: true, reparto: "mitad" })]);
    const r = await repo.yaCargadosAMano("yo", [
      { id: "santander:1", fecha: "2026-12-14", montoArs: 89999 },
      { id: "santander:2", fecha: "2026-12-14", montoArs: 89999 }, // el segundo igual no: ya se usó
      { id: "santander:3", fecha: "2026-12-30", montoArs: 1000 },
    ]);
    expect([...r]).toEqual(["santander:1"]);
  });

  it("un compartido que cargó uno a mano se reconoce en el resumen de quien lo pagó", async () => {
    const repo = await import("./repositorio");
    // Agus anota que Ailu pagó la cena, mitad cada uno
    await repo.guardarMovimientos([gastoManual("yo", { ...base, fecha: "2026-11-05", descripcion: "cena", monto: 31000, compartido: true, pagoYo: false, reparto: "mitad" })]);
    const mov = [{ id: "p:mp:900", fecha: "2026-11-06", montoArs: 31000 }];
    expect([...(await repo.yaCargadosAMano("pareja", mov))]).toEqual(["p:mp:900"]);
    expect([...(await repo.yaCargadosAMano("yo", mov))]).toEqual([]); // no la pagó él
  });

  it("una transferencia entre los dos entra una sola vez aunque suban los dos Mercado Pago", async () => {
    const repo = await import("./repositorio");
    // Agus le manda 20.000 a Ailu y lo importa desde su Mercado Pago
    await repo.guardarMovimientos([{
      ...plataManual("yo", { fecha: "2026-11-20", monto: 20000, motivo: "transferencia", nota: "", diYo: true }),
      id: "mp:555", fuente: "mercadopago",
    }]);
    // en el de Ailu la misma operación es un ingreso: monto -20.000 desde su lado
    const suya = alLadoDelTitular("pareja", {
      ...plataManual("yo", { fecha: "2026-11-20", monto: 20000, motivo: "transferencia", nota: "", diYo: true }),
      id: idSegun("pareja", "mp:555"), fuente: "mercadopago", monto: -20000, montoArs: -20000,
    });
    expect(suya.montoArs).toBe(20000);
    expect([...(await repo.transferenciasDelOtroResumen("pareja", [suya]))]).toEqual(["p:mp:555"]);
    // y al revés: lo que ya subió ella no lo vuelve a sumar él
    expect([...(await repo.transferenciasDelOtroResumen("yo", [{ id: "mp:556", fecha: "2026-11-21", montoArs: 20000 }]))]).toEqual([]);
  });
});

describe("importación desde el lado de la pareja", () => {
  const imp = { id: "p:mp:1", fuente: "mercadopago" as const };
  it("su gasto personal queda como de ella", () => {
    const m = alLadoDelTitular("pareja", { ...gastoManual("yo", { ...base, compartido: false, pagoYo: true, reparto: "mitad" }), ...imp });
    expect(m).toMatchObject({ de: "pareja", pagadoPor: "pareja", destino: "personal" });
  });
  it("compartido: lo pagó ella y la parte se da vuelta", () => {
    const mitad = alLadoDelTitular("pareja", { ...gastoManual("yo", { ...base, compartido: true, pagoYo: false, reparto: "mitad" }), ...imp, parteMia: 50 });
    const todoDeAgus = alLadoDelTitular("pareja", { ...mitad, pagadoPor: "yo", parteMia: 0 });
    expect(mitad).toMatchObject({ pagadoPor: "pareja", parteMia: 50, de: "pareja" });
    expect(todoDeAgus.parteMia).toBe(100);
    expect(calcularSaldo([{ ...todoDeAgus, montoArs: 1000, pagadoPor: "pareja", tipo: "gasto" } as never]).ars).toBe(-1000);
  });
  it("lo que ella le manda a él: el titular recibe (negativo)", () => {
    const m = alLadoDelTitular("pareja", { ...plataManual("yo", { fecha: base.fecha, monto: 3000, motivo: "transferencia", nota: "", diYo: true }), ...imp });
    expect(m).toMatchObject({ montoArs: -3000, monto: -3000, pagadoPor: "pareja" });
  });
  it("cada uno solo guarda ids de su propio resumen", () => {
    expect(esDeResumenDe("pareja", idSegun("pareja", "mp:9"))).toBe(true);
    expect(esDeResumenDe("yo", idSegun("pareja", "mp:9"))).toBe(false);
    expect(esDeResumenDe("yo", "mp:9")).toBe(true);
  });
});

describe("Movimientos para la pareja (PGlite en memoria)", () => {
  it("ve lo suyo y lo compartido, nunca lo personal del titular", async () => {
    const repo = await import("./repositorio");
    await repo.guardarMovimientos([
      { ...gastoManual("yo", { ...base, fecha: "2026-09-03", descripcion: "solo del titular", categoria: "Sin categoría", compartido: false, pagoYo: true, reparto: "mitad" }), id: "mp:t1", fuente: "mercadopago" },
      { ...gastoManual("pareja", { ...base, fecha: "2026-09-04", descripcion: "solo de ella", categoria: "Sin categoría", compartido: false, pagoYo: true, reparto: "mitad" }), id: "p:mp:e1", fuente: "mercadopago" },
      { ...gastoManual("yo", { ...base, fecha: "2026-09-05", descripcion: "de los dos", categoria: "Sin categoría", compartido: true, pagoYo: true, reparto: "mitad" }), id: "mp:c1", fuente: "mercadopago" },
    ]);
    const deElla = await repo.listarMovimientos({ periodo: "2026-09" }, "pareja");
    expect(deElla.map((f) => f.descripcion).sort()).toEqual(["de los dos", "solo de ella"]);
    expect(deElla.find((f) => f.descripcion === "solo de ella")?.de).toBe("pareja");
    expect((await repo.listarMovimientos({ periodo: "2026-09" }, "yo")).map((f) => f.descripcion).sort()).toEqual(["de los dos", "solo del titular"]);
    expect(await repo.periodosCargados("pareja")).toContain("2026-09");
    expect(await repo.puedeEditar("pareja", "mp:t1")).toBe(false);
    expect(await repo.puedeEditar("pareja", "mp:c1")).toBe(true);
  });
});
