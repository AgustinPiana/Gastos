import { TrendingDown, TrendingUp } from "lucide-react";

export const plata = (n: number, moneda = "ARS") =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: moneda, maximumFractionDigits: moneda === "ARS" ? 0 : 2 }).format(n);

/** Título de página con bajada y acción opcional a la derecha. */
export function Encabezado({ titulo, bajada, children }: { titulo: React.ReactNode; bajada?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 lg:mb-8">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{titulo}</h1>
        {bajada && <p className="mt-1.5 max-w-2xl text-sm text-tenue">{bajada}</p>}
      </div>
      {children}
    </div>
  );
}

/**
 * Variación contra el promedio. Gastar más es lo que hay que mirar: coral; gastar menos, verde.
 * La flecha repite la dirección para no depender solo del color.
 */
export function ChipVariacion({ variacion, grande = false }: { variacion: number | null; grande?: boolean }) {
  if (variacion === null) return <span className="chip bg-superficie-2 text-tenue">sin comparación</span>;
  const v = Math.round(variacion * 100);
  if (Math.abs(v) <= 2) return <span className={`chip bg-superficie-2 text-tenue ${grande ? "text-sm" : ""}`}>igual que siempre</span>;
  const sube = v > 0;
  const Icono = sube ? TrendingUp : TrendingDown;
  return (
    <span className={`chip ${grande ? "px-3 py-1 text-sm" : ""} ${sube ? "bg-acento/15 text-acento" : "bg-compartido/15 text-compartido"}`}>
      <Icono className={grande ? "size-4" : "size-3.5"} />
      {sube ? "+" : ""}{v} %
    </span>
  );
}
