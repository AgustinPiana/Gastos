"use client";

import { Fragment, useState, type ReactNode } from "react";

export interface FilaQueQueda {
  id: string;
  nodo: ReactNode;
}

/**
 * Una lista que no pierde filas mientras la estás revisando.
 *
 * Al cambiar algo de un gasto la página se vuelve a pedir y, con un filtro puesto ("sin categoría",
 * una categoría, solo personal…), el gasto que ya no coincide desaparecería en el momento. Acá se
 * queda en su lugar (con lo que le cambiaste) hasta que cambies el filtro o vuelvas a entrar.
 * `clave` identifica el filtro: si cambia, la lista arranca de cero.
 */
export function FilasQueQuedan({ clave, filas }: { clave: string; filas: FilaQueQueda[] }) {
  const [vistas, setVistas] = useState(filas);
  const [ultimas, setUltimas] = useState(filas);
  const [claveVista, setClaveVista] = useState(clave);

  // patrón de React para ajustar el estado cuando cambian las props (sin efectos)
  if (filas !== ultimas) {
    setUltimas(filas);
    setClaveVista(clave);
    if (clave !== claveVista) {
      setVistas(filas);
    } else {
      setVistas(mezclar(vistas, filas));
    }
  }

  return vistas.map((f) => <Fragment key={f.id}>{f.nodo}</Fragment>);
}

/**
 * Sigue el orden nuevo (así un gasto recién cargado aparece en su fecha, no al final) y vuelve a
 * meter las filas que ya no coinciden con el filtro justo después de la que tenían antes.
 */
export function mezclar<T extends { id: string }>(vistas: T[], filas: T[]): T[] {
  const actuales = new Set(filas.map((f) => f.id));
  const despuesDe = new Map<string | null, T[]>();
  let anterior: string | null = null;
  for (const f of vistas) {
    if (actuales.has(f.id)) anterior = f.id;
    else despuesDe.set(anterior, [...(despuesDe.get(anterior) ?? []), f]);
  }
  const salida: T[] = [...(despuesDe.get(null) ?? [])];
  for (const f of filas) salida.push(f, ...(despuesDe.get(f.id) ?? []));
  return salida;
}
