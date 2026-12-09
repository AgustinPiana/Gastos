import { describe, expect, it } from "vitest";
import { normalizarComercio } from "./formato";
import { clasificar, type Regla } from "./reglas";
import type { Movimiento } from "./tipos";

let id = 0;
const regla = (r: Partial<Regla> & Pick<Regla, "patron" | "destino">): Regla => ({
  id: ++id, coincidencia: "contiene", fuente: null, categoria: "Alimentos", origen: "inicial", ...r,
});

const mov = (descripcion: string, extra: Partial<Movimiento> = {}): Movimiento => ({
  id: descripcion, fuente: "mercadopago", fecha: "2026-11-01", periodo: "2026-11", descripcion,
  comercio: normalizarComercio(descripcion), monto: 100, moneda: "ARS", montoArs: 100, cuota: null,
  tipo: "gasto", referencia: null, archivo: "x", ...extra,
});

const reglas = [
  regla({ patron: "pampas", destino: "compartido" }),
  regla({ patron: "coto", destino: "preguntar" }),
  regla({ patron: "personal", coincidencia: "exacto", destino: "personal", categoria: "Internet y teléfono" }),
  regla({ patron: "google", destino: "personal", categoria: "Otros" }),
  regla({ patron: "google youtube", destino: "compartido", categoria: "Suscripciones" }),
  regla({ patron: "netflix", fuente: "macro", destino: "compartido", categoria: "Suscripciones" }),
];

describe("clasificación por reglas", () => {
  it("el mismo comercio en tarjeta y en Mercado Pago cae en la misma regla", () => {
    expect(clasificar(mov("Merpago*pampas", { fuente: "santander" }), reglas)).toMatchObject({ destino: "compartido", revisar: false });
    expect(clasificar(mov("Pampas de quilmes"), reglas)).toMatchObject({ destino: "compartido", revisar: false });
  });

  it("'preguntar' deja el movimiento marcado para decidir", () => {
    expect(clasificar(mov("Coto"), reglas)).toMatchObject({ categoria: "Alimentos", revisar: true });
  });

  it("sin regla: personal, Sin categoría, a revisar", () => {
    expect(clasificar(mov("Juan Perez"), reglas)).toEqual({ destino: "personal", categoria: "Sin categoría", revisar: true, reglaId: null });
  });

  it("gana la regla más específica", () => {
    expect(clasificar(mov("GOOGLE *YouTubeP Abc12def"), reglas).categoria).toBe("Suscripciones");
    expect(clasificar(mov("Google Play"), reglas).categoria).toBe("Otros");
    // exacto: "personal" no atrapa "personal flow"
    expect(clasificar(mov("PERSONAL"), reglas).categoria).toBe("Internet y teléfono");
    expect(clasificar(mov("Personal Trainer Gym"), reglas).revisar).toBe(true);
  });

  it("respeta la fuente de la regla", () => {
    expect(clasificar(mov("NETFLIX.COM", { fuente: "macro" }), reglas).destino).toBe("compartido");
    expect(clasificar(mov("NETFLIX.COM", { fuente: "santander" }), reglas).revisar).toBe(true);
  });

  it("los impuestos van solos a su categoría", () => {
    expect(clasificar(mov("Impuesto de sellos", { tipo: "impuesto" }), reglas)).toMatchObject({ categoria: "Impuestos y comisiones", revisar: false });
  });

  it("normaliza sin perder el nombre del comercio", () => {
    expect(normalizarComercio("GRUPOGERENCIADOR027")).toBe("grupogerenciador027");
    expect(normalizarComercio("Anthropic* claud in1us58ub")).toBe("anthropic claud");
    expect(normalizarComercio("Merpago*xiaohongzheng")).toBe("xiaohongzheng");
  });
});

describe("comercios que preguntan siempre", async () => {
  const { noSeAprende } = await import("./reglas");
  it("preguntar y sin categoría = no se aprende", () => {
    expect(noSeAprende({ destino: "preguntar", categoria: null })).toBe(true);
    expect(noSeAprende({ destino: "preguntar", categoria: "Alimentos" })).toBe(false);
    expect(noSeAprende({ destino: "personal", categoria: null })).toBe(false);
    expect(noSeAprende(null)).toBe(false);
  });
});
