import { beforeAll, describe, expect, it } from "vitest";
import { armarDashboard } from "./analisis";
import { gastoManual } from "./manual";
import type { MovimientoConfirmado } from "./repositorio";

beforeAll(() => {
  process.env.LINGUINI_PGLITE_DIR = "memory://";
  delete process.env.DATABASE_URL;
});

/** Una transferencia que le entra a Ailu por Mercado Pago (ingreso: monto negativo). */
const entrada = (id: string, fecha: string, monto: number): MovimientoConfirmado => ({
  id: `p:mp:${id}`, fuente: "mercadopago", fecha, periodo: fecha.slice(0, 7), descripcion: "Transferencia recibida de una amiga",
  comercio: "una amiga", monto: -monto, moneda: "ARS", montoArs: -monto, cuota: null, tipo: "ingreso", referencia: id, archivo: "mp.csv",
  destino: null, categoria: null, pagadoPor: "pareja", parteMia: 100, de: "pareja",
});

describe("me deben e ingresos", () => {
  it("el restorán de 30.000 con dos amigas: su gasto son 10.000 y le deben 20.000", async () => {
    const repo = await import("./repositorio");
    const deudas = await import("./deudas");
    const resto = gastoManual("pareja", { fecha: "2026-12-05", descripcion: "Restorán", monto: 30000, categoria: "Salidas", compartido: false, pagoYo: true, reparto: "mio" });
    await repo.guardarMovimientos([resto]);

    expect(await deudas.guardarDeudas("pareja", resto.id, [{ quien: "Sofi", monto: 10000 }, { quien: "Caro", monto: 10000 }])).toBeNull();
    // no se puede deber más que el total, ni anotar deudas en gastos ajenos
    expect(await deudas.guardarDeudas("pareja", resto.id, [{ quien: "Sofi", monto: 40000 }])).toBe("supera-el-total");
    expect(await deudas.guardarDeudas("yo", resto.id, [{ quien: "Sofi", monto: 1 }])).toBe("no-es-tuyo");

    const [fila] = await repo.gastosPersonales("pareja", "2026-12", false);
    expect(fila).toMatchObject({ monto: 10000, total: 30000, leDeben: 20000 });
    const d = armarDashboard(await repo.movimientosParaAnalisis("pareja"), "2026-12", [])!;
    expect(d.mes.personal).toBe(10000);

    const pendientes = await deudas.deudasPendientes("pareja");
    expect(pendientes.map((x) => x.quien)).toEqual(["Sofi", "Caro"]);
  });

  it("Sofi le transfiere: se sugiere, se enlaza y no cuenta como ingreso; el sueldo sí", async () => {
    const repo = await import("./repositorio");
    const deudas = await import("./deudas");
    await repo.guardarMovimientos([entrada("1", "2026-12-07", 10000)]);
    await repo.guardarMovimientos([deudas.ingresoManual("pareja", { fecha: "2026-12-01", descripcion: "Sueldo", monto: 900000, categoria: "Sueldo" })]);

    const pendientes = await deudas.deudasPendientes("pareja");
    const sugerencias = await deudas.sugerirCobros("pareja", pendientes);
    // las dos deben 10.000, pero la transferencia se sugiere una sola vez
    expect(sugerencias.size).toBe(1);
    const [deudaId, ingreso] = [...sugerencias][0];
    expect(ingreso.id).toBe("p:mp:1");
    expect(await deudas.marcarCobrada("pareja", deudaId, ingreso.id)).toBe(true);

    const ingresos = await deudas.ingresosDelMes("pareja", "2026-12");
    expect(ingresos.find((i) => i.id === "p:mp:1")).toMatchObject({ categoria: "Devolución", saldaA: ["Sofi"] });
    const d = armarDashboard(await repo.movimientosParaAnalisis("pareja"), "2026-12", [])!;
    expect(d.mes.ingresos).toBe(900000);
    expect(d.mes.personal).toBe(10000); // el gasto no cambia: lo de Sofi ya estaba descontado
    expect((await deudas.deudasPendientes("pareja")).map((x) => x.quien)).toEqual(["Caro"]);
  });

  it("Caro pagó y se marcó a mano; cuando llega la transferencia en el resumen, se enlaza sola", async () => {
    const repo = await import("./repositorio");
    const deudas = await import("./deudas");
    const [caro] = await deudas.deudasPendientes("pareja");
    await deudas.marcarCobrada("pareja", caro.id);
    expect(await deudas.deudasPendientes("pareja")).toEqual([]);

    const { hoyAR } = await import("./manual");
    const llega = entrada("2", hoyAR(), 10000);
    await repo.guardarMovimientos([llega]);
    expect(await deudas.enlazarCobrosImportados("pareja", [llega])).toBe(1);
    const ingresos = await deudas.ingresosDelMes("pareja", llega.periodo);
    expect(ingresos.find((i) => i.id === llega.id)?.categoria).toBe("Devolución");

    // deshacer el pago lo vuelve a pendiente y el ingreso deja de ser devolución
    await deudas.desmarcarCobrada("pareja", caro.id);
    expect((await deudas.deudasPendientes("pareja")).map((x) => x.quien)).toEqual(["Caro"]);
    expect((await deudas.ingresosDelMes("pareja", llega.periodo)).find((i) => i.id === llega.id)?.categoria).toBeNull();
  });

  it("borrar las pendientes deja las cobradas", async () => {
    const repo = await import("./repositorio");
    const deudas = await import("./deudas");
    const [fila] = await repo.gastosPersonales("pareja", "2026-12", false);
    expect(await deudas.guardarDeudas("pareja", fila.id, [])).toBeNull();
    const quedan = await deudas.deudasDeGastos("pareja", [fila.id]);
    expect(quedan.map((x) => [x.quien, Boolean(x.cobradaEl)])).toEqual([["Sofi", true]]);
  });
});
