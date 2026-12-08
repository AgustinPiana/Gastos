import { ChevronLeft, ChevronRight, TrendingDown, TrendingUp } from "lucide-react";
import Link from "next/link";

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

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const nombreMes = (p: string) => `${MESES[Number(p.slice(5, 7)) - 1]} ${p.slice(0, 4)}`;

/** "← diciembre 2026 →" entre los meses que tienen datos. `periodos` va del más nuevo al más viejo. */
export function SelectorMes({ periodos, actual, href }: { periodos: string[]; actual: string; href: (p: string) => string }) {
  const i = periodos.indexOf(actual);
  const anterior = periodos[i + 1];
  const siguiente = i > 0 ? periodos[i - 1] : undefined;
  const flecha = (p: string | undefined, etiqueta: string, Icono: typeof ChevronLeft) =>
    p ? (
      <Link href={href(p)} aria-label={etiqueta} className="grid size-9 place-items-center rounded-full bg-superficie text-tenue hover:bg-superficie-2 hover:text-tinta"><Icono className="size-5" /></Link>
    ) : (
      <span className="grid size-9 place-items-center text-tenue/30"><Icono className="size-5" /></span>
    );
  return (
    <div className="flex items-center gap-1">
      {flecha(anterior, "Mes anterior", ChevronLeft)}
      <span className="min-w-40 text-center text-lg font-semibold capitalize">{nombreMes(actual)}</span>
      {flecha(siguiente, "Mes siguiente", ChevronRight)}
    </div>
  );
}
