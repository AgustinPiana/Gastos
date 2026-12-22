import type { Rol } from "./acceso";
import { FUENTES_ESPERADAS } from "./analisis";
import { cuotasDeLosDos, type ProximasCuotas } from "./cuotas";
import { hoyAR } from "./manual";
import { proyectar, type Ajustes, type Proyeccion } from "./proyeccion";
import { ajustesDeProyeccion, cuotasPara, movimientosParaAnalisis } from "./repositorio";

/** Cuotas y proyección de una persona, listas para mostrar (Resumen, Cuotas y Proyección usan lo mismo). */
export async function loQueViene(rol: Rol, filas?: Awaited<ReturnType<typeof movimientosParaAnalisis>>): Promise<{ cuotas: ProximasCuotas; proyeccion: Proyeccion; ajustes: Ajustes }> {
  const hoy = hoyAR().slice(0, 7);
  const [{ propias, delOtro }, ajustes, movs] = await Promise.all([cuotasPara(rol), ajustesDeProyeccion(rol), filas ?? movimientosParaAnalisis(rol)]);
  const cuotas = cuotasDeLosDos(propias, delOtro, hoy);
  const montosCargados = [...propias.filas, ...delOtro.filas].filter((f) => f.fuente === "manual").map((f) => f.montoArs);
  // la pareja carga a mano: no hay resúmenes que puedan faltar
  const proyeccion = proyectar({ filas: movs, esperadas: rol === "yo" ? FUENTES_ESPERADAS : [], cuotas: cuotas.meses, montosCargados, ajustes, hoy });
  return { cuotas, proyeccion, ajustes };
}
