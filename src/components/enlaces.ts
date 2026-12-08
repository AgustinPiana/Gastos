import { ArrowLeftRight, HeartHandshake, LayoutGrid, Upload, User, Wand2 } from "lucide-react";

/** Secciones de la app (se usan en la barra lateral, las pestañas y la página "Más"). */
export const PRINCIPALES = [
  { href: "/", texto: "Resumen", Icono: LayoutGrid },
  { href: "/personales", texto: "Personales", Icono: User },
  { href: "/compartido", texto: "Compartidos", Icono: HeartHandshake },
];

/** Solo el titular: tienen datos de sus cuentas. */
export const DEL_TITULAR = [
  { href: "/movimientos", texto: "Movimientos", Icono: ArrowLeftRight },
  { href: "/importar", texto: "Importar", Icono: Upload },
  { href: "/reglas", texto: "Reglas", Icono: Wand2 },
];
