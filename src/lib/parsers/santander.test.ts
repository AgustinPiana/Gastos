import { describe, expect, it } from "vitest";
import { convertirDolares } from "../cambio";
import { esSantander, parsearSantander } from "./santander";

// Texto con el mismo formato que devuelve unpdf para un resumen real, con datos inventados.
const resumen = (o: { cierre: string; vto: string; pago?: string; extra?: string; total: string; usd?: string }) => `Resumen Visa N° 000000001
Fulano De Tal
CUIT: 30-50000845-4
Cierre
actual
${o.cierre}
Vencimiento
actual
${o.vto}
Copia fiel de carácter informativo 1 de 5
Pago anterior y devoluciones
Fecha Descripción Monto en pesos Monto en dólares
01/09/26 Saldo anterior $ 1.000,00 U$S 10,00
${o.pago ?? "Su pago en pesos -$ 1.000,00"}
${o.extra ?? ""}
Saldo del resumen anterior $ 0,00 U$S 0,00
Movimientos de Fulano De Tal
Visa crédito terminada en 1234
Fecha Descripción Cuota Comprobante Monto en pesos Monto en dólares
08/08/26 Merpago*tienda 2 de 3 578057 $ 36.666,00
17/09/26 Merpago*almacen 678786 $ 3.188,60
Nic argentina 002602 $ 8.500,00
Copia fiel de carácter informativo 2 de 5
19/09/26 Anthropic* claude sub 480294 U$S 20,00
Subtotal de Fulano De Tal $ 48.354,60 U$S 20,00
Impuestos, intereses y percepciones
Fecha Descripción Monto en pesos Monto en dólares
${o.cierre} Impuesto de sellos $ $ 1.000,00
Db.rg 5617 30% ( 30000,00 ) $ 9.000,00
Total a pagar $ ${o.total} U$S ${o.usd ?? "20,00"}
Mínimo a pagar $ 1.000,00
Términos y condiciones
Plan V: abonando el pago mínimo de $ 28460,00`;

describe("parser Santander", () => {
  const r = parsearSantander(resumen({ cierre: "01/10/26", vto: "09/10/26", total: "58.354,60" }), "oct.pdf");

  it("reconoce el archivo", () => {
    expect(esSantander(resumen({ cierre: "01/10/26", vto: "09/10/26", total: "0,00" }))).toBe(true);
    expect(esSantander("otro banco")).toBe(false);
  });

  it("lee consumos, cuotas, fechas heredadas e impuestos", () => {
    expect(r.advertencias.filter((a) => !a.includes("TC"))).toEqual([]);
    expect(r.movimientos.map((m) => [m.fecha, m.comercio, m.monto, m.moneda, m.tipo])).toEqual([
      ["2026-08-08", "tienda", 36666, "ARS", "gasto"],
      ["2026-09-17", "almacen", 3188.6, "ARS", "gasto"],
      ["2026-09-17", "nic argentina", 8500, "ARS", "gasto"],
      ["2026-09-19", "anthropic claude sub", 20, "USD", "gasto"],
      ["2026-10-01", "impuesto de sellos", 1000, "ARS", "impuesto"],
      ["2026-10-01", "db.rg 5617 30% ( 30000,00 )", 9000, "ARS", "impuesto"],
    ]);
    expect(r.movimientos[0].cuota).toEqual({ actual: 2, total: 3 });
    expect(r.movimientos.every((m) => m.periodo === "2026-10")).toBe(true);
  });

  it("controla subtotal y total a pagar", () => {
    expect(r.controles).toHaveLength(2);
    const mal = parsearSantander(resumen({ cierre: "01/10/26", vto: "09/10/26", total: "99.999,99" }), "x.pdf");
    expect(mal.advertencias.some((a) => a.includes("total a pagar no cuadra"))).toBe(true);
  });

  it("el mismo consumo en otra cuota tiene otro id, y el mismo archivo da los mismos ids", () => {
    const ids = r.movimientos.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    const otra = parsearSantander(resumen({ cierre: "01/10/26", vto: "09/10/26", total: "58.354,60" }), "copia.pdf");
    expect(otra.movimientos.map((m) => m.id)).toEqual(ids);
  });

  it("toma devoluciones como reintegros negativos", () => {
    const d = parsearSantander(
      resumen({ cierre: "01/10/26", vto: "09/10/26", total: "53.354,60", extra: "15/09/26 Devolucion tienda -$ 5.000,00" }),
      "dev.pdf",
    );
    expect(d.movimientos.find((m) => m.tipo === "reintegro")?.monto).toBe(-5000);
    expect(d.advertencias.filter((a) => !a.includes("TC"))).toEqual([]);
  });

  it("pasa dólares con el TC del pago del resumen siguiente, o estimado con la percepción", () => {
    const oct = parsearSantander(resumen({ cierre: "01/10/26", vto: "09/10/26", total: "58.354,60" }), "oct.pdf");
    const nov = parsearSantander(
      resumen({ cierre: "29/10/26", vto: "11/11/26", total: "58.354,60", pago: "Su pago en pesos 89.154,60 tc1540,000 -$ 58.354,60 -U$S 20,00" }),
      "nov.pdf",
    );
    convertirDolares([nov, oct]);
    expect(oct.movimientos.find((m) => m.moneda === "USD")).toMatchObject({ montoArs: 30800, cambio: { tc: 1540, estimado: false } });
    // nov no tiene resumen siguiente: estima con 30000 / 20
    expect(nov.movimientos.find((m) => m.moneda === "USD")).toMatchObject({ montoArs: 30000, cambio: { tc: 1500, estimado: true } });
  });
});
