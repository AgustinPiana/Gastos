import { ArrowLeftRight, Banknote, CalendarClock, ChartLine, HeartHandshake, LayoutGrid, Sparkles, Upload, User, Wallet, Wand2 } from "lucide-react";

/** Secciones de la app (se usan en la barra lateral, las pestañas y la página "Más"). */
export const PRINCIPALES = [
  { href: "/", texto: "Resumen", Icono: LayoutGrid },
  { href: "/personales", texto: "Personales", Icono: User },
  { href: "/compartido", texto: "Compartidos", Icono: HeartHandshake },
  { href: "/preguntar", texto: "Preguntale", Icono: Sparkles },
];


/** Cuánto tiene y cuánto debe; solo para quien lo sigue (ver sigueHaber). */
export const DE_HABER = [{ href: "/haber", texto: "Haber", Icono: Banknote }];

/** Movimientos, importar y reglas. */
export const DEL_TITULAR = [
  { href: "/movimientos", texto: "Movimientos", Icono: ArrowLeftRight },
  { href: "/importar", texto: "Importar", Icono: Upload },
  { href: "/reglas", texto: "Reglas", Icono: Wand2 },
];

/** Lo que se viene: cuotas y proyección. */
export const A_FUTURO = [
  { href: "/cuotas", texto: "Cuotas", Icono: CalendarClock },
  { href: "/proyeccion", texto: "Proyección", Icono: ChartLine },
];

/** Solo para quien sigue ingresos y deudas (ver sigueIngresos). */
export const DE_INGRESOS = [{ href: "/ingresos", texto: "Ingresos", Icono: Wallet }];
