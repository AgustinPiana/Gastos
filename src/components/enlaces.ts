import { ArrowLeftRight, HeartHandshake, LayoutGrid, Sparkles, Upload, User, Wand2 } from "lucide-react";

/** Secciones de la app (se usan en la barra lateral, las pestañas y la página "Más"). */
export const PRINCIPALES = [
  { href: "/", texto: "Resumen", Icono: LayoutGrid },
  { href: "/personales", texto: "Personales", Icono: User },
  { href: "/compartido", texto: "Compartidos", Icono: HeartHandshake },
  { href: "/preguntar", texto: "Preguntale", Icono: Sparkles },
];

const IMPORTAR = { href: "/importar", texto: "Importar", Icono: Upload };

/** Solo el titular: tienen datos de sus cuentas. */
export const DEL_TITULAR = [
  { href: "/movimientos", texto: "Movimientos", Icono: ArrowLeftRight },
  IMPORTAR,
  { href: "/reglas", texto: "Reglas", Icono: Wand2 },
];

/** Lo de "Tus cuentas" para cada uno: la pareja solo importa sus resúmenes. */
export const deTusCuentas = (rol: "yo" | "pareja") => (rol === "yo" ? DEL_TITULAR : [IMPORTAR]);
