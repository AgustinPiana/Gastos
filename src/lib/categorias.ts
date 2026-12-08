/**
 * Categorías de gasto. Cada una pertenece a un grupo, que reemplaza la "evaluación" manual
 * de la planilla vieja: el dashboard compara fijos, esenciales y gustos mes a mes.
 */
export type Grupo = "fijos" | "esenciales" | "gustos" | "impuestos" | "otros";

export const GRUPOS: Record<Grupo, string> = {
  fijos: "Fijos",
  esenciales: "Esenciales",
  gustos: "Gustos",
  impuestos: "Impuestos y comisiones",
  otros: "Sin categoría",
};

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
  "Internet y teléfono": "fijos",
  "Tuenti": "fijos",
  "Suscripciones": "fijos",
  "Seguros": "fijos",
  "Comida afuera y delivery": "gustos",
  "Salidas": "gustos",
  "Ropa": "gustos",
  "Regalos": "gustos",
  "Viajes": "gustos",
  "Juegos y entretenimiento": "gustos",
  "Otros": "otros",
  "Impuestos y comisiones": "impuestos",
} as const satisfies Record<string, Grupo>;

export type Categoria = keyof typeof CATEGORIAS;

export const LISTA_CATEGORIAS = Object.keys(CATEGORIAS) as Categoria[];

export const esCategoria = (c: string): c is Categoria => c in CATEGORIAS;

export const grupoDe = (c: string): Grupo => (esCategoria(c) ? CATEGORIAS[c] : "otros");
