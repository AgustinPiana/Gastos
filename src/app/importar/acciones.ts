"use server";

import { revalidatePath } from "next/cache";
import { exigirTitular } from "@/lib/acceso";
import { esCategoria } from "@/lib/categorias";
import { opcionesDeLectura } from "@/lib/config";
import { procesarArchivos } from "@/lib/parsers";
import { clasificar, type Clasificacion } from "@/lib/reglas";
import { guardarMovimientos, guardarReglas, idsExistentes, obtenerReglas, quitarPagosManualesRepetidos, yaCargadosAMano, type MovimientoConfirmado, type ReglaNueva } from "@/lib/repositorio";
import { TIPOS_QUE_SON_GASTO, type Fuente, type Movimiento } from "@/lib/tipos";

export interface ArchivoLeido {
  archivo: string;
  fuente: Fuente | null;
  cantidad: number;
  controles: string[];
  advertencias: string[];
}

export interface FilaPropuesta {
  mov: Movimiento;
  /** null en lo que no es gasto (transferencias propias, ahorro, ingresos, pagos con la pareja). */
  propuesta: Clasificacion | null;
  yaCargado: boolean;
  /** No está en la base con ese id, pero lo cargaron a mano en la app (mismo monto y fecha cercana). */
  cargadoAMano?: boolean;
}

export interface Lectura {
  archivos: ArchivoLeido[];
  filas: FilaPropuesta[];
  repetidosEnLoSubido: number;
}

export async function leerArchivos(form: FormData): Promise<Lectura> {
  await exigirTitular();
  const archivos = await Promise.all(
    form.getAll("archivos").filter((f): f is File => f instanceof File && f.size > 0)
      .map(async (f) => ({ nombre: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })),
  );
  const resultados = await procesarArchivos(archivos, opcionesDeLectura());

  // El mismo resumen subido dos veces en la misma tanda: queda uno.
  const vistos = new Set<string>();
  const movimientos = resultados.flatMap((r) => r.movimientos).filter((m) => !vistos.has(m.id) && vistos.add(m.id));
  const repetidosEnLoSubido = resultados.reduce((s, r) => s + r.movimientos.length, 0) - movimientos.length;

  const [reglas, existentes, aMano] = await Promise.all([
    obtenerReglas(),
    idsExistentes(movimientos.map((m) => m.id)),
    yaCargadosAMano(movimientos.filter((m) => m.tipo === "gasto")),
  ]);

  return {
    archivos: resultados.map((r) => ({
      archivo: r.archivo, fuente: r.fuente, cantidad: r.movimientos.length, controles: r.controles, advertencias: r.advertencias,
    })),
    filas: movimientos
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .map((mov) => ({
        mov,
        propuesta: TIPOS_QUE_SON_GASTO.includes(mov.tipo) ? clasificar(mov, reglas) : null,
        yaCargado: existentes.has(mov.id) || aMano.has(mov.id),
        cargadoAMano: !existentes.has(mov.id) && aMano.has(mov.id),
      })),
    repetidosEnLoSubido,
  };
}

export interface Confirmacion {
  nuevos: number;
  repetidos: number;
  reglas: number;
  /** "saldamos" cargados a mano que coincidieron con una transferencia importada */
  saldados: number;
}

export async function confirmarImportacion(movs: MovimientoConfirmado[], reglas: ReglaNueva[]): Promise<Confirmacion> {
  await exigirTitular();
  for (const m of movs) {
    if (m.destino && m.destino !== "personal" && m.destino !== "compartido") throw new Error(`Destino inválido en ${m.id}`);
    if (m.categoria && !esCategoria(m.categoria)) throw new Error(`Categoría inválida en ${m.id}`);
    if (!(m.parteMia >= 0 && m.parteMia <= 100)) throw new Error(`Parte inválida en ${m.id}`);
  }
  for (const r of reglas) {
    if (!r.patron.trim() || (r.categoria && !esCategoria(r.categoria))) throw new Error(`Regla inválida: ${r.patron}`);
  }
  const { nuevos, repetidos } = await guardarMovimientos(movs);
  const n = await guardarReglas(reglas);
  // la transferencia real reemplaza al "saldamos" cargado a mano
  const saldados = await quitarPagosManualesRepetidos(movs);
  revalidatePath("/");
  revalidatePath("/compartido");
  revalidatePath("/movimientos");
  return { nuevos, repetidos, reglas: n, saldados };
}
