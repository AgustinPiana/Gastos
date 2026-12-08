import type { Rol } from "./acceso";
import type { MovimientoConfirmado } from "./repositorio";

/**
 * Importación para cualquiera de los dos. La validación se hace desde el lado de quien sube
 * ("yo pagué", "mi parte"); acá se pasa al lado del titular, que es como se guarda todo.
 */

/** Los resúmenes de la pareja llevan prefijo: una transferencia entre los dos tiene el mismo número en las dos cuentas. */
const PREFIJO_PAREJA = "p:";

export const idSegun = (rol: Rol, id: string) => (rol === "pareja" ? PREFIJO_PAREJA + id : id);

export const esDeResumenDe = (rol: Rol, id: string) => id.startsWith(PREFIJO_PAREJA) === (rol === "pareja");

/** Lo que validó quien subió el resumen, contado desde el titular. */
export function alLadoDelTitular(rol: Rol, m: MovimientoConfirmado): MovimientoConfirmado {
  if (rol === "yo") return { ...m, pagadoPor: "yo", de: "yo" };
  if (m.tipo === "pago_pareja") {
    // en su cuenta, positivo = ella mandó; para el saldo, positivo = mandó el titular
    return {
      ...m, pagadoPor: m.monto > 0 ? "pareja" : "yo", parteMia: 100, de: "pareja",
      monto: -m.monto, montoArs: m.montoArs === null ? null : -m.montoArs,
    };
  }
  return {
    ...m,
    pagadoPor: "pareja",
    parteMia: m.destino === "compartido" ? 100 - m.parteMia : 100,
    de: "pareja",
  };
}
