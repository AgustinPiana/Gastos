import { db } from "./db";
import { CATEGORIAS, esCategoria, GRUPOS_ELEGIBLES, SIN_CATEGORIA, type Categoria, type Grupo, type GruposDeCategorias } from "./categorias";

/**
 * A qué grupo va cada categoría. Es una sola hoja para los dos, como las reglas. En la base solo
 * están los cambios: lo que no figura usa el grupo que trae la app (CATEGORIAS).
 */
export async function gruposDeCategorias(): Promise<GruposDeCategorias> {
  const b = await db();
  const cambios = await b.query<{ categoria: string; grupo: Grupo }>(`SELECT categoria, grupo FROM grupos_de_categoria`);
  const mapa: Record<Categoria, Grupo> = { ...CATEGORIAS };
  for (const c of cambios) if (esCategoria(c.categoria) && c.categoria !== SIN_CATEGORIA && GRUPOS_ELEGIBLES.includes(c.grupo)) mapa[c.categoria] = c.grupo;
  return mapa;
}

export async function cambiarGrupo(categoria: string, grupo: string): Promise<boolean> {
  if (!esCategoria(categoria) || categoria === SIN_CATEGORIA || !(GRUPOS_ELEGIBLES as string[]).includes(grupo)) return false;
  const b = await db();
  if (CATEGORIAS[categoria] === grupo) await b.query(`DELETE FROM grupos_de_categoria WHERE categoria = $1`, [categoria]);
  else await b.query(`INSERT INTO grupos_de_categoria (categoria, grupo) VALUES ($1, $2) ON CONFLICT (categoria) DO UPDATE SET grupo = EXCLUDED.grupo`, [categoria, grupo]);
  return true;
}
