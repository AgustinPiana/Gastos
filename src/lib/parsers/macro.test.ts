import { describe, expect, it } from "vitest";
import { convertirDolares } from "../cambio";
import { esMacro, parsearMacro } from "./macro";

// Mismo formato de ancho fijo que el texto copiado de la web de Macro, con datos inventados.
const nov = `Sucursal:	459 - QUILMES CUIT 30-50001008-4	Cart.
CIERRE 26 Nov 26      VENCIMIENTO 04 Dic 26
    Fecha       Comprobante Referencia                                                   $                    u$s
                            SALDO ANTERIOR                                 114.879,56          0,00
    11 Noviembre   26           SU PAGO EN PESOS                          114.879,56-
               31 Octubre     26 097222 *  JUEGOS ONLINE    123456789USD      124,99                      124,99
               01 Noviembre   26 471007 *  STREAMING.COM    11111111111111111           19999,00
               09 Noviembre   26 313156 *  PEDIDOSYA*RESTO C.02/03                      16529,00
               19 Noviembre   26 268973 *  GOOGLE *YouTubeP Abc12def                    10299,00
               20 Noviembre   26 268974 *  DEVOLUCION TIENDA                             1000,00-
               TARJETA 5603 Total Consumos de FULANO DE TAL                             45827,00 *      124,99 *
               26 Noviembre   26           IMPUESTO DE SELLOS        $                  2165,53
               26 Noviembre   26           IMPUESTO DE SELLOS      P $                  2406,00
               26 Noviembre   26           IVA RG 4240 21%(   30298,00)                 6362,58
               26 Noviembre   26           DB.RG 5617  30% (   230781,96 )             69234,58
 TNA 70,38	 TEM 5,79	 TNA 0,00	 TEM 0,00	  Saldo Actual	  $ 125.995,69	  U$S 124,99
`;

// Resumen siguiente: pagó $ 125.995,69 + U$S 124,99 a $ 1.600 = $ 325.979,69
const dic = nov
  .replace("CIERRE 26 Nov 26      VENCIMIENTO 04 Dic 26", "CIERRE 30 Dic 26      VENCIMIENTO 07 Ene 27")
  .replace("114.879,56          0,00", "125.995,69        124,99")
  .replace("11 Noviembre   26           SU PAGO EN PESOS                          114.879,56-", "04 Diciembre   26           SU PAGO EN PESOS                          325.979,69-");

describe("parser Macro", () => {
  const r = parsearMacro(nov, "nov.txt");

  it("reconoce el archivo", () => {
    expect(esMacro(nov)).toBe(true);
    expect(esMacro("RELEASE_DATE;TRANSACTION_TYPE")).toBe(false);
  });

  it("lee consumos en pesos y dólares, cuotas, devoluciones e impuestos", () => {
    expect(r.advertencias).toEqual([]);
    expect(r.controles).toHaveLength(2);
    const v = r.movimientos.map((m) => [m.fecha, m.comercio, m.monto, m.moneda, m.tipo]);
    expect(v).toEqual([
      ["2026-10-31", "juegos online", 124.99, "USD", "gasto"],
      ["2026-11-01", "streaming.com", 19999, "ARS", "gasto"],
      ["2026-11-09", "pedidosya resto", 16529, "ARS", "gasto"],
      ["2026-11-19", "google youtubep", 10299, "ARS", "gasto"],
      ["2026-11-20", "devolucion tienda", -1000, "ARS", "reintegro"],
      ["2026-11-26", "impuesto de sellos", 2165.53, "ARS", "impuesto"],
      ["2026-11-26", "impuesto de sellos p", 2406, "ARS", "impuesto"],
      ["2026-11-26", "iva rg 4240 21%( 30298,00)", 6362.58, "ARS", "impuesto"],
      ["2026-11-26", "db.rg 5617 30% ( 230781,96 )", 69234.58, "ARS", "impuesto"],
    ]);
    expect(r.movimientos[2].cuota).toEqual({ actual: 2, total: 3 });
    expect(r.movimientos.every((m) => m.periodo === "2026-12")).toBe(true);
  });

  it("estima el TC con la percepción menos los servicios digitales, y usa el real con el resumen siguiente", () => {
    const solo = parsearMacro(nov, "nov.txt");
    convertirDolares([solo]);
    expect(solo.movimientos[0].cambio).toEqual({ tc: 1604, estimado: true });

    const conSiguiente = parsearMacro(nov, "nov.txt");
    const siguiente = parsearMacro(dic, "dic.txt");
    expect(siguiente.resumen?.tcPagoAnterior).toBe(1600);
    convertirDolares([conSiguiente, siguiente]);
    expect(conSiguiente.movimientos[0]).toMatchObject({ montoArs: 199984, cambio: { tc: 1600, estimado: false } });
  });
});
