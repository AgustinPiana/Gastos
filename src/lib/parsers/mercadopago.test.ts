import { describe, expect, it } from "vitest";
import { esMercadoPago, parsearMercadoPago } from "./mercadopago";

const csv = `INITIAL_BALANCE;CREDITS;DEBITS;FINAL_BALANCE
1.000,00;1.200.126,31;-1.111.416,00;89.710,31

RELEASE_DATE;TRANSACTION_TYPE;REFERENCE_ID;TRANSACTION_NET_AMOUNT;PARTIAL_BALANCE
01-11-2026;Ingreso de dinero ;100;1.000.000,00;1.001.000,00
02-11-2026;Pago Sube viajes;101;-1.276,06;999.723,94
03-11-2026;Pago con QR Carniceria Ejemplo;102;-20.000,00;979.723,94
04-11-2026;Pago en tienda física Almacén Ejemplo;103;-13.690,00;966.033,94
05-11-2026;Pago de servicio Edesur;104;-48.950,94;917.083,00
06-11-2026;Transferencia enviada Fulano De Tal;105;-100.000,00;817.083,00
07-11-2026;Transferencia enviada Amiga Ejemplo;106;-27.300,00;789.783,00
08-11-2026;Transferencia recibida Amigo Ejemplo;107;200.000,00;989.783,00
09-11-2026;Dinero reservado Viaje;108;-400.000,00;589.783,00
10-11-2026;Compra de dólar MEP ;109;-500.199,00;89.584,00
10-11-2026;Devolución de dinero Compra de dólar MEP;109;126,31;89.710,31`;

describe("parser Mercado Pago", () => {
  const r = parsearMercadoPago(csv, "mp.csv", { titulares: ["Fulano de Tal"], pareja: ["Amiga Ejemplo"] });
  const por = (ref: string) => r.movimientos.find((m) => m.referencia === ref)!;

  it("reconoce el archivo y cuadra saldos", () => {
    expect(esMercadoPago(csv)).toBe(true);
    expect(r.advertencias).toEqual([]);
    expect(r.controles[0]).toContain("cuadra");
  });

  it("clasifica cada tipo de movimiento", () => {
    expect(por("100").tipo).toBe("ingreso");
    expect(por("101")).toMatchObject({ tipo: "gasto", comercio: "sube viajes", monto: 1276.06 });
    expect(por("102").comercio).toBe("carniceria ejemplo");
    expect(por("103").comercio).toBe("almacen ejemplo");
    expect(por("104").comercio).toBe("edesur");
    expect(por("105").tipo).toBe("transferencia_propia"); // ignora mayúsculas
    expect(por("106")).toMatchObject({ tipo: "pago_pareja", comercio: "amiga ejemplo" });
    expect(por("107")).toMatchObject({ tipo: "ingreso", monto: -200000 });
    expect(por("108").tipo).toBe("ahorro");
  });

  it("la compra de dólares y su devolución comparten operación pero no id", () => {
    const mep = r.movimientos.filter((m) => m.referencia === "109");
    expect(mep.map((m) => m.tipo)).toEqual(["ahorro", "ahorro"]);
    expect(mep.map((m) => m.id)).toEqual(["mp:109", "mp:109:2"]);
  });

  it("avisa si el saldo final no cuadra", () => {
    const mal = parsearMercadoPago(csv.replace(/;89\.710,31$/m, ";1,00"), "mal.csv", { titulares: [] });
    expect(mal.advertencias.some((a) => a.includes("saldo final no cuadra"))).toBe(true);
  });
});
