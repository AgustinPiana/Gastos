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
      const nuevas = new Map(filas.map((f) => [f.id, f]));
      const ya = new Set(vistas.map((f) => f.id));
      setVistas([...vistas.map((f) => nuevas.get(f.id) ?? f), ...filas.filter((f) => !ya.has(f.id))]);
    }
  }

  return vistas.map((f) => <Fragment key={f.id}>{f.nodo}</Fragment>);
}
