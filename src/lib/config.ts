/** Configuración personal, desde variables de entorno (nada de nombres en el código). */
const lista = (v?: string) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

/**
 * Nombres para leer las transferencias de quien sube el resumen: las que van a sus propias cuentas
 * y las que son con el otro. Para la pareja es al revés que para el titular.
 */
export function opcionesDeLectura(rol: "yo" | "pareja" = "yo") {
  /** Nombre del titular tal como aparece en las transferencias: "Apellido Nombre". */
  const titular = lista(process.env.LINGUINI_TITULARES);
  /** Nombre de la pareja tal como aparece en las transferencias. */
  const pareja = lista(process.env.LINGUINI_PAREJA);
  return rol === "yo" ? { titulares: titular, pareja } : { titulares: pareja, pareja: titular };
}

/** Cómo mostrar a tu pareja en la app. */
export const apodoPareja = () => process.env.LINGUINI_PAREJA_APODO || lista(process.env.LINGUINI_PAREJA)[0]?.split(" ")[0] || "Pareja";

/** Cómo mostrar al titular (el dueño de los resúmenes) en la vista de su pareja. */
export const apodoTitular = () => process.env.LINGUINI_APODO || "Titular";

/** El nombre de la otra persona, según quién está mirando. */
export const apodoDelOtro = (rol: "yo" | "pareja") => (rol === "yo" ? apodoPareja() : apodoTitular());
