import type { Base } from "./index";

/** Desde qué mes las cuotas cargadas a mano cuentan solas; antes, cada uno anotaba el pago si quería. */
const DESDE = "2027-01-01";

/**
 * Las cuotas cargadas a mano cuentan como gasto en el mes que les toca, como las de un resumen
 * importado: acá se crean las que ya llegaron, hasta el mes en curso. Se puede correr mil veces:
 * el id es siempre el mismo y las que se borraron no vuelven.
 * Si a una cuota le cambiaron la categoría, las siguientes la heredan.
 */
export async function asentarCuotas(b: Base, hoy: string): Promise<void> {
  await b.query(`
    INSERT INTO movimientos (id, fuente, fecha, periodo, descripcion, comercio, monto, moneda, monto_ars, cuota_actual, cuota_total,
      tipo, archivo, destino, categoria, pagado_por, parte_mia, de, medio)
    SELECT x.id, 'manual', x.fecha, to_char(x.fecha, 'YYYY-MM'), x.nombre || ' (cuota ' || x.n || ' de ' || x.total || ')', lower(x.nombre),
      x.monto, 'ARS', x.monto, x.n, x.total, 'gasto', 'cuotas', x.destino,
      coalesce((SELECT m.categoria FROM movimientos m
                WHERE m.id LIKE 'cuota:' || x.compra || ':%' AND m.categoria <> 'Sin categoría' ORDER BY m.cuota_actual DESC LIMIT 1),
        x.categoria, 'Sin categoría'),
      x.de, x.parte_mia, x.de, 'credito'
    FROM (
      SELECT c.id AS compra, 'cuota:' || c.id || ':' || n AS id, n, c.nombre, c.total, c.monto, c.destino, c.categoria, c.de, c.parte_mia,
        ((c.periodo || '-01')::date + make_interval(months => n - c.proxima))::date AS fecha
      FROM cuotas_cargadas c CROSS JOIN LATERAL generate_series(c.proxima, c.total) n
    ) x
    WHERE x.fecha BETWEEN '${DESDE}'::date AND $1::date AND NOT EXISTS (SELECT 1 FROM borrados WHERE borrados.id = x.id)
    ON CONFLICT (id) DO NOTHING`, [hoy]);
}
