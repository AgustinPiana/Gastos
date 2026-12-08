"use client";

import { useState, useTransition } from "react";
import { nombreVisible } from "@/lib/analisis";
import { LISTA_CATEGORIAS } from "@/lib/categorias";
import type { CambioMovimiento, MovimientoListado } from "@/lib/repositorio";
import { NOMBRES_FUENTE, type TipoMovimiento } from "@/lib/tipos";
import { corregirMovimiento, quitarManual } from "./acciones";

const plata = (n: number, moneda = "ARS") =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: moneda, maximumFractionDigits: moneda === "ARS" ? 0 : 2 }).format(n);
const fechaCorta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`;

const OTROS_TIPOS: Partial<Record<TipoMovimiento, string>> = {
  transferencia_propia: "Entre tus cuentas",
  pago_pareja: "Con tu pareja",
  ingreso: "Ingreso",
  ahorro: "Ahorro",
};

const selector = "max-w-full border-b border-transparent bg-transparent outline-none hover:border-linea focus:border-tinta disabled:text-tenue";

export function FilaMovimiento({ m, apodo }: { m: MovimientoListado; apodo: string }) {
  const [d, setD] = useState(m);
  const [guardando, empezar] = useTransition();
  const [error, setError] = useState(false);
  const [quitado, setQuitado] = useState(false);

  const cambiar = (c: CambioMovimiento) => {
    const anterior = d;
    setD({ ...d, ...c });
    setError(false);
    empezar(async () => {
      try {
        await corregirMovimiento(m.id, c);
      } catch {
        setD(anterior);
        setError(true);
      }
    });
  };

  if (quitado) return null;
  const esGasto = m.tipo === "gasto" || m.tipo === "reintegro" || m.tipo === "impuesto";
  const destinoUI = (
    <>
      {esGasto ? (
          <>
            <select
              aria-label="Destino" value={d.destino ?? "personal"}
              onChange={(e) => {
                const destino = e.target.value as "personal" | "compartido";
                cambiar({ destino, parteMia: destino === "compartido" ? 50 : 100, pagadoPor: "yo" });
              }}
              className={`${selector} ${d.destino === "compartido" ? "text-compartido" : ""}`}
            >
              <option value="personal">Personal</option>
              <option value="compartido">Compartido</option>
            </select>
            {d.destino === "compartido" && (
              <select
                aria-label="Reparto" value={d.parteMia}
                onChange={(e) => cambiar({ parteMia: Number(e.target.value) })}
                className={`block text-xs text-tenue ${selector}`}
              >
                <option value={50}>mitad cada uno</option>
                <option value={0}>todo de {apodo}</option>
                {![50, 0].includes(d.parteMia) && <option value={d.parteMia}>tu parte {d.parteMia} %</option>}
              </select>
            )}
          </>
        ) : (
          <span className="text-tenue">{OTROS_TIPOS[m.tipo] ?? m.tipo}</span>
        )}
    </>
  );
  const categoriaUI = esGasto && (
          <select
            aria-label="Categoría" value={d.categoria ?? "Otros"} disabled={m.tipo === "impuesto"}
            onChange={(e) => cambiar({ categoria: e.target.value })}
            className={`${selector} ${(d.categoria ?? "Otros") === "Otros" ? "text-acento" : ""}`}
          >
            {LISTA_CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
          </select>
        );

  return (
    <tr className={`border-b border-linea/60 align-top ${guardando ? "opacity-60" : ""}`}>
      <td className="cifra py-2 pr-3 text-tenue">{fechaCorta(m.fecha)}</td>
      <td className="py-2 pr-3">
        {nombreVisible(m.comercio) || m.descripcion}
        <span className="block text-xs text-tenue">
          {NOMBRES_FUENTE[m.fuente]}
          {m.descripcion.toLowerCase() !== m.comercio && ` · ${m.descripcion}`}
        </span>
        {error && <span className="block text-xs text-acento">No se pudo guardar.</span>}
        <span className="mt-1 flex flex-wrap items-start gap-x-4 md:hidden">
          <span>{destinoUI}</span>
          {categoriaUI}
        </span>
      </td>
      <td className="hidden py-2 pr-3 md:table-cell">{destinoUI}</td>
      <td className="hidden py-2 pr-3 md:table-cell">{categoriaUI}</td>
      <td className={`cifra py-2 text-right ${m.monto < 0 ? "text-compartido" : ""}`}>
        {m.moneda === "USD" && <span className="block text-xs text-tenue">{plata(m.monto, "USD")}</span>}
        {plata(m.montoArs)}
      </td>
      <td className="py-2 pl-2 text-right">
        {m.fuente === "manual" && (
          <button
            onClick={() => {
              if (!confirm("¿Quitar este movimiento cargado a mano?")) return;
              setQuitado(true);
              empezar(() => quitarManual(m.id));
            }}
            className="text-xs text-tenue underline underline-offset-4 hover:text-acento"
          >
            Quitar
          </button>
        )}
      </td>
    </tr>
  );
}
