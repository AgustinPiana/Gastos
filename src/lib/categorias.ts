/**
 * Categorías de gasto. Cada una pertenece a un grupo, que reemplaza la "evaluación" manual
 * de la planilla vieja: el dashboard compara fijos, esenciales y gustos mes a mes.
 */
export type Grupo = "fijos" | "esenciales" | "gustos" | "impuestos" | "otros" | "sin";

export const GRUPOS: Record<Grupo, string> = {
  fijos: "Fijos",
  esenciales: "Esenciales",
  gustos: "Gustos",
  impuestos: "Impuestos y comisiones",
  otros: "Otros",
  sin: "Sin categoría",
};

/** Lo que todavía no se clasificó. "Otros" es una categoría más, elegida a propósito. */
export const SIN_CATEGORIA = "Sin categoría";

export const CATEGORIAS = {
  "Alimentos": "esenciales",
  "Transporte": "esenciales",
  "Auto": "esenciales",
  "Salud": "esenciales",
  "Gatos": "esenciales",
  "Casa": "esenciales",
  "Alquiler": "fijos",
  "Expensas": "fijos",
  "Luz": "fijos",
  "Gas": "fijos",
  "Internet": "fijos",
  "Municipal": "fijos",
  "Tuenti": "fijos",
  "Suscripciones": "fijos",
  "Seguro incendio": "fijos",
  "Oficina - alacena": "esenciales",
  "Oficina - almuerzos": "esenciales",
  "Oficina - gastos": "esenciales",
  "Delivery": "gustos",
  "Salidas": "gustos",
  "Kiosco": "gustos",
  "Deporte": "gustos",
  "Personal": "gustos",
  "Ropa": "gustos",
  "Regalos": "gustos",
  "Viajes": "gustos",
  "Juegos y entretenimiento": "gustos",
  "Otros": "otros",
  "Impuestos y comisiones": "impuestos",
  "Sin categoría": "sin",
} as const satisfies Record<string, Grupo>;

export type Categoria = keyof typeof CATEGORIAS;

/** En orden alfabético; "Otros" y "Sin categoría" al final. */
export const LISTA_CATEGORIAS = (Object.keys(CATEGORIAS) as Categoria[]).sort((a, b) => {
  const ultimo = (c: string) => (c === "Sin categoría" ? 2 : c === "Otros" ? 1 : 0);
  return ultimo(a) - ultimo(b) || a.localeCompare(b, "es");
});

/** Categorías que solo usa la pareja: al titular no le aparecen (salvo que un gasto ya la tenga). */
const SOLO_PAREJA = new Set<string>(["Oficina - almuerzos", "Oficina - gastos", "Personal"]);

/** Lo que se ofrece en los desplegables según quién mira. Lo compartido usa la lista del titular. */
export function categoriasPara(rol: "yo" | "pareja", actual?: string | null): Categoria[] {
  return LISTA_CATEGORIAS.filter((c) => rol === "pareja" || !SOLO_PAREJA.has(c) || c === actual);
}

export const esCategoria = (c: string): c is Categoria => c in CATEGORIAS;

/** A dónde se puede mandar una categoría desde Reglas ("sin" es solo para lo no clasificado). */
export const GRUPOS_ELEGIBLES: Grupo[] = ["fijos", "esenciales", "gustos", "impuestos", "otros"];

/** El grupo de cada categoría, con los cambios hechos en Reglas (ver grupos.ts). */
export type GruposDeCategorias = Record<Categoria, Grupo>;

/** Sin `grupos`, el que trae la app. Para mostrar o sumar, pasar siempre los elegidos. */
export const grupoDe = (c: string | null | undefined, grupos: GruposDeCategorias = CATEGORIAS): Grupo => (c && esCategoria(c) ? grupos[c] : "sin");

export const sinCategoria = (c: string | null | undefined) => grupoDe(c) === "sin";
