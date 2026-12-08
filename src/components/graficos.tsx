"use client";

import Link from "next/link";
import { useState } from "react";

const plata = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
const compacto = (n: number) => `$ ${new Intl.NumberFormat("es-AR", { notation: "compact", maximumFractionDigits: 1 }).format(n)}`;
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const mesCorto = (p: string) => `${MESES[Number(p.slice(5, 7)) - 1]} ${p.slice(2, 4)}`;
const NOMBRES_FUENTE: Record<string, string> = { mercadopago: "Mercado Pago", santander: "Santander", macro: "Macro" };

export function Leyenda() {
  return (
    <div className="flex gap-5 text-xs text-tenue">
      <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-serie-personal" />Personal</span>
      <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-sm bg-serie-compartido" />Tu parte de lo compartido</span>
    </div>
  );
}

interface MesGrafico {
  periodo: string;
  personal: number;
  compartidoMio: number;
  faltan: string[];
}

/** Barras apiladas por mes. Clic en una barra: ver ese mes. */
export function GraficoMeses({ meses, seleccionado }: { meses: MesGrafico[]; seleccionado: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...meses.map((m) => m.personal + m.compartidoMio));
  const alto = 180;
  const activo = meses.find((m) => m.periodo === (hover ?? seleccionado));

  return (
    <figure>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <Leyenda />
        <div className="text-xs text-tenue" aria-live="polite">
          {activo && (
            <>
              <span className="capitalize text-tinta">{mesCorto(activo.periodo)}</span>
              {" · "}personal {plata(activo.personal)} · compartido {plata(activo.compartidoMio)} ·{" "}
              <span className="text-tinta">{plata(activo.personal + activo.compartidoMio)}</span>
              {activo.faltan.length > 0 && <span className="text-acento"> · faltan {activo.faltan.map((f) => NOMBRES_FUENTE[f] ?? f).join(", ")}</span>}
            </>
          )}
        </div>
      </div>
      <div className="relative mt-8 flex items-end gap-3 border-b border-tinta/40" style={{ height: alto }}>
        {/* guía recesiva en el máximo */}
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-linea" />
        <span className="pointer-events-none absolute -top-4 right-0 text-[10px] text-tenue">{compacto(max)}</span>
        {meses.map((m) => {
          const total = m.personal + m.compartidoMio;
          const sel = m.periodo === seleccionado;
          const incompleto = m.faltan.length > 0;
          return (
            <Link
              key={m.periodo}
              href={`/?mes=${m.periodo}`}
              onMouseEnter={() => setHover(m.periodo)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(m.periodo)}
              onBlur={() => setHover(null)}
              aria-label={`${mesCorto(m.periodo)}: ${plata(total)}${incompleto ? " (incompleto)" : ""}`}
              className="relative flex h-full max-w-14 flex-1 flex-col justify-end"
            >
              {sel && <span className="cifra absolute inset-x-0 text-center text-[11px]" style={{ bottom: `calc(${(total / max) * 100}% + 4px)` }}>{compacto(total)}</span>}
              <div className={`flex flex-col gap-[2px] ${incompleto ? "opacity-45" : ""} ${hover && hover !== m.periodo ? "opacity-70" : ""}`}>
                {m.compartidoMio > 0 && (
                  <div className="rounded-t-[4px] bg-serie-compartido" style={{ height: (m.compartidoMio / max) * (alto - 2) }} />
                )}
                <div
                  className={`bg-serie-personal ${m.compartidoMio > 0 ? "" : "rounded-t-[4px]"}`}
                  style={{ height: Math.max(0, (m.personal / max) * (alto - 2)) }}
                />
              </div>
            </Link>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-3">
        {meses.map((m) => (
          <div key={m.periodo} className={`max-w-14 flex-1 text-center text-[11px] ${m.periodo === seleccionado ? "font-medium text-tinta" : "text-tenue"}`}>
            {mesCorto(m.periodo)}
            {m.faltan.length > 0 && <span className="text-acento">*</span>}
          </div>
        ))}
      </div>
      {meses.some((m) => m.faltan.length > 0) && (
        <p className="mt-2 text-xs text-tenue"><span className="text-acento">*</span> Mes incompleto: falta importar alguna fuente.</p>
      )}
      <details className="mt-3 text-xs text-tenue">
        <summary className="cursor-pointer">Ver como tabla</summary>
        <table className="mt-2">
          <tbody>
            {meses.map((m) => (
              <tr key={m.periodo}>
                <td className="pr-4">{mesCorto(m.periodo)}</td>
                <td className="cifra pr-4 text-right">{plata(m.personal)}</td>
                <td className="cifra pr-4 text-right">{plata(m.compartidoMio)}</td>
                <td className="cifra text-right text-tinta">{plata(m.personal + m.compartidoMio)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

interface CategoriaGrafico {
  categoria: string;
  personal: number;
  compartidoMio: number;
  total: number;
  promedio: number | null;
}

/** Barras horizontales por categoría, con una marca del promedio de los meses anteriores. */
export function GraficoCategorias({ categorias }: { categorias: CategoriaGrafico[] }) {
  const [hover, setHover] = useState<string | null>(null);
  const visibles = categorias.filter((c) => c.total > 0);
  const max = Math.max(1, ...visibles.map((c) => Math.max(c.total, c.promedio ?? 0)));
  const ancho = (n: number) => `${(Math.max(0, n) / max) * 100}%`;

  return (
    <figure>
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1">
        <Leyenda />
        <span className="flex items-center gap-1.5 text-xs text-tenue"><i className="inline-block h-3 w-[2px] bg-tinta" />Promedio de los 3 meses anteriores</span>
      </div>
      <ul className="space-y-2.5">
        {visibles.map((c) => {
          const abierto = hover === c.categoria;
          return (
            <li
              key={c.categoria}
              onMouseEnter={() => setHover(c.categoria)}
              onMouseLeave={() => setHover(null)}
              className="grid grid-cols-[minmax(6rem,11rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm"
            >
              <span className="truncate">{c.categoria}</span>
              <span className="relative flex h-3 items-center">
                <span className="flex h-full gap-[2px]" style={{ width: ancho(c.total) }}>
                  {c.personal > 0 && <span className="h-full rounded-l-[2px] bg-serie-personal last:rounded-r-[4px]" style={{ width: `${(c.personal / c.total) * 100}%` }} />}
                  {c.compartidoMio > 0 && <span className="h-full rounded-r-[4px] bg-serie-compartido first:rounded-l-[2px]" style={{ width: `${(c.compartidoMio / c.total) * 100}%` }} />}
                </span>
                {c.promedio !== null && c.promedio > 0 && (
                  <span className="absolute -top-1 h-5 w-[2px] bg-tinta" style={{ left: ancho(c.promedio) }} title={`Promedio ${plata(c.promedio)}`} />
                )}
              </span>
              <span className="cifra text-right">{plata(c.total)}</span>
              {abierto && (
                <span className="col-span-3 -mt-1 text-xs text-tenue">
                  Personal {plata(c.personal)} · compartido {plata(c.compartidoMio)}
                  {c.promedio !== null && ` · promedio ${plata(c.promedio)}`}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
