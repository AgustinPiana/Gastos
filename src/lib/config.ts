/** Configuración personal, desde variables de entorno (nada de nombres en el código). */
const lista = (v?: string) => (v ?? "").split(",").map((s) => s.trim()).filter(Boolean);

export function opcionesDeLectura() {
  return {
    /** Tu nombre tal como aparece en transferencias a tus cuentas: "Apellido Nombre". */
    titulares: lista(process.env.LINGUINI_TITULARES),
    /** Nombre de tu pareja tal como aparece en las transferencias. */
    pareja: lista(process.env.LINGUINI_PAREJA),
  };
}

/** Cómo mostrar a tu pareja en la app. */
export const apodoPareja = () => process.env.LINGUINI_PAREJA_APODO || lista(process.env.LINGUINI_PAREJA)[0]?.split(" ")[0] || "Pareja";
