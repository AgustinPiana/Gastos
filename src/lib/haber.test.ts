import { beforeAll, beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { ingresoManual, guardarDeudas, deudasPendientes, marcarCobrada } from "./deudas";
import { gastoManual, plataManual } from "./manual";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});
const hoy = (d: string) => vi.setSystemTime(new Date(`${d}T15:00:00Z`));
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); });
afterEach(() => { vi.useRealTimers(); });

const gasto = (id: string, fecha: string, monto: number, x: Partial<Parameters<typeof gastoManual>[1]> = {}, rol: "yo" | "pareja" = "pareja") => ({
  ...gastoManual(rol, { fecha, descripcion: id, monto, categoria: "Salidas", compartido: false, pagoYo: true, reparto: "mitad", medio: "efectivo", ...x }), id: `manual:${id}`,
});

describe("haber (PGlite en memoria)", () => {
  it("sigue efectivo, Mercado Pago y crédito desde lo que tenía", async () => {
    const repo = await import("./repositorio");
    const h = await import("./haber");
    const ver = async () => { const x = (await h.haberDe("pareja"))!; return [x.efectivo, x.mercadopago, x.total, x.credito]; };
    hoy("2026-12-30");
    expect(await h.haberDe("pareja")).toBeNull();
    await repo.guardarMovimientos([gasto("viejo", "2026-12-20", 999)]);
    await h.guardarHaber("pareja", { efectivo: 50000, mercadopago: 200000, credito: 30000 });
    expect((await h.haberDe("pareja"))!.desde).toBe("2026-12-30");
    // cuenta desde ese mismo día: un compartido que pagó ella baja entero; el que pagó él, nada
    await repo.guardarMovimientos([
      gasto("super de hoy", "2026-12-30", 6000, { compartido: true, medio: "efectivo" }),
      gasto("lo pago el hoy", "2026-12-30", 9000, { compartido: true, pagoYo: false }),
    ]);
    expect(await ver()).toEqual([44000, 200000, 244000, 30000]);
    await repo.borrarMovimiento("pareja", "manual:super de hoy");
    hoy("2027-01-10");
    expect(await ver()).toEqual([50000, 200000, 250000, 30000]);

    await repo.guardarMovimientos([
      gasto("cafe", "2027-01-02", 5000),
      gasto("super", "2027-01-03", 40000, { compartido: true, medio: "mercadopago" }), // lo pagó entero ella
      gasto("ropa", "2027-01-04", 20000, { medio: "credito" }),
      gasto("lo pago el", "2027-01-04", 70000, { compartido: true, pagoYo: false }),
      gasto("personal de el", "2027-01-04", 8000, {}, "yo"),
      ingresoManual("pareja", { fecha: "2027-01-05", descripcion: "Sueldo", monto: 500000, categoria: "Sueldo", medio: "mercadopago" }),
      plataManual("pareja", { fecha: "2027-01-06", monto: 10000, motivo: "prestamo", nota: "", diYo: true, medio: "efectivo" }),
      plataManual("yo", { fecha: "2027-01-06", monto: 3000, motivo: "prestamo", nota: "", diYo: true, medio: "mercadopago" }),
      h.paseManual("pareja", { fecha: "2027-01-07", monto: 60000, pase: "saque" }),
      h.paseManual("pareja", { fecha: "2027-01-08", monto: 25000, pase: "tarjeta_mp" }),
      gasto("futuro", "2027-02-01", 1),
    ]);
    // efectivo: 50 − 5 − 10 + 60 = 95; MP: 200 − 40 + 500 + 3 − 60 − 25 = 578; crédito: 30 + 20 − 25
    expect(await ver()).toEqual([95000, 578000, 673000, 25000]);
    // los pases no son gasto ni ingreso
    expect((await repo.gastosPersonales("pareja", "2027-01", false)).map((g) => g.id).sort()).toEqual(["manual:cafe", "manual:ropa"]);
    expect(await h.haberDe("yo")).toBeNull();

    // cuotas: toda la compra es deuda, y no baja sola al pasar el mes
    await repo.guardarCuotaCargada("pareja", { nombre: "Heladera", monto: 10000, proxima: 1, total: 6, periodo: "2027-02", compartida: true });
    await repo.guardarCuotaCargada("yo", { nombre: "De él", monto: 7777, proxima: 1, total: 6, periodo: "2027-02", compartida: true });
    expect((await ver())[3]).toBe(85000);
    hoy("2027-04-10");
    expect((await ver())[3]).toBe(85000);

    // corregir: queda justo lo que dice, y un gasto viejo cargado después no se descuenta
    await repo.guardarMovimientos([gasto("de hoy", "2027-04-10", 500)]);
    await h.guardarHaber("pareja", { efectivo: 1000, mercadopago: 2000, credito: 40000 });
    expect(await ver()).toEqual([1000, 2000, 3000, 40000]);
    await repo.guardarMovimientos([gasto("olvidado", "2027-04-01", 300), gasto("nuevo", "2027-04-10", 100)]);
    expect(await ver()).toEqual([900, 2000, 2900, 40000]);
    await repo.borrarMovimiento("pareja", "manual:nuevo");
    expect((await ver())[0]).toBe(1000);
    await repo.recuperarBorrado("pareja", "manual:nuevo");
    expect((await ver())[0]).toBe(900);
  });

  it("pregunta lo que no dice con qué se pagó, y solo ella lo contesta", async () => {
    const repo = await import("./repositorio");
    const h = await import("./haber");
    hoy("2027-05-10");
    await h.guardarHaber("pareja", { efectivo: 10000, mercadopago: 10000, credito: 0 });
    await repo.guardarMovimientos([
      gasto("cargado por el", "2027-05-10", 4000, { compartido: true, pagoYo: false, medio: null }, "yo"),
      { ...plataManual("yo", { fecha: "2027-05-10", monto: 1000, motivo: "prestamo", nota: "", diYo: true }), id: "manual:plata" },
    ]);
    let x = (await h.haberDe("pareja"))!;
    expect(x.sinMedio.map((f) => [f.id, f.monto])).toEqual([["manual:cargado por el", -4000], ["manual:plata", 1000]]);
    expect(x.total).toBe(20000);
    expect(await h.cambiarMedio("yo", "manual:cargado por el", "efectivo")).toBe(false);
    expect(await h.cambiarMedio("pareja", "manual:plata", "credito")).toBe(false);
    expect(await h.cambiarMedio("pareja", "manual:cargado por el", "credito")).toBe(true);
    expect(await h.cambiarMedio("pareja", "manual:plata", "efectivo")).toBe(true);
    x = (await h.haberDe("pareja"))!;
    expect([x.sinMedio.length, x.efectivo, x.mercadopago, x.credito]).toEqual([0, 11000, 10000, 4000]);
  });

  it("lo que le devuelven entra donde dice, una sola vez", async () => {
    const repo = await import("./repositorio");
    const h = await import("./haber");
    hoy("2027-06-10");
    await h.guardarHaber("pareja", { efectivo: 10000, mercadopago: 10000, credito: 0 });
    await repo.guardarMovimientos([gasto("resto", "2027-06-10", 9000)]);
    await guardarDeudas("pareja", "manual:resto", [{ quien: "Sofi", monto: 3000 }, { quien: "Caro", monto: 3000 }]);
    const [sofi, caro] = await deudasPendientes("pareja");
    await marcarCobrada("pareja", sofi.id, null, "efectivo");
    await marcarCobrada("pareja", caro.id);
    let x = (await h.haberDe("pareja"))!;
    expect([x.efectivo, x.sinMedio.map((f) => f.nombre)]).toEqual([4000, ["Caro te pagó"]]);
    expect(await h.cambiarMedio("pareja", x.sinMedio[0].id, "mercadopago")).toBe(true);
    x = (await h.haberDe("pareja"))!;
    expect([x.efectivo, x.mercadopago, x.sinMedio.length]).toEqual([4000, 13000, 0]);
  });

  it("al importar su Mercado Pago no se cuenta dos veces lo cargado a mano", async () => {
    const repo = await import("./repositorio");
    const h = await import("./haber");
    hoy("2027-07-10");
    await h.guardarHaber("pareja", { efectivo: 0, mercadopago: 100000, credito: 0 });
    await repo.guardarMovimientos([
      gasto("en efectivo", "2027-07-10", 1500), gasto("por mp", "2027-07-10", 2500, { medio: "mercadopago" }),
      ingresoManual("pareja", { fecha: "2027-07-10", descripcion: "Venta", monto: 7000, categoria: "Ventas", medio: "mercadopago" }),
    ]);
    const imp = (id: string, montoArs: number) => ({ id, fecha: "2027-07-10", montoArs });
    expect([...(await repo.yaCargadosAMano("pareja", [imp("a", 1500), imp("b", 2500), imp("c", -7000)]))].sort()).toEqual(["b", "c"]);
    await repo.guardarMovimientos([{ ...gasto("x", "2027-07-10", 1500, { medio: null }), id: "p:mp:1", fuente: "mercadopago" }]);
    const x = (await h.haberDe("pareja"))!;
    expect([x.mercadopago, x.sinMedio.length]).toEqual([100000 - 2500 + 7000 - 1500, 0]);
  });
});
