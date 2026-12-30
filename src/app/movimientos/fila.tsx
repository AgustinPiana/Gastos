"use client";

import { Eye, EyeOff, Trash2 } from "lucide-react";
import { diaYFecha } from "@/lib/fechas";
import { useState, useTransition } from "react";
import type { Rol } from "@/lib/acceso";
import { FechaEditable } from "@/components/fecha-editable";
import { NombreEditable } from "@/components/nombre-editable";
import { nombreVisible } from "@/lib/analisis";
import { categoriasPara, SIN_CATEGORIA, sinCategoria } from "@/lib/categorias";
import type { CambioMovimiento, MovimientoListado } from "@/lib/repositorio";
import { NOMBRES_FUENTE, type TipoMovimiento } from "@/lib/tipos";
import { borrar } from "../cargar/acciones";
import { corregirMovimiento, recordarCategoria } from "./acciones";

const plata = (n: number, moneda = "ARS") =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: moneda, maximumFractionDigits: moneda === "ARS" ? 0 : 2 }).format(n);
const fechaCorta = (iso: string) => `${diaYFecha(iso)}/${iso.slice(2, 4)}`;

const OTROS_TIPOS: Partial<Record<TipoMovimiento, string>> = {
  transferencia_propia: "Entre tus cuentas",
  pago_pareja: "Con tu pareja",
  ingreso: "Ingreso",
  ahorro: "Ahorro",
};

/**
 * Una fila de Movimientos. Se guarda desde el titular (parte_mia = su %); acá se muestra y se edita
 * desde quien mira.
 */
export function FilaMovimiento({ m, apodo, rol }: { m: MovimientoListado; apodo: string; rol: Rol }) {
  const desdeQuienMira = (parte: number) => (rol === "yo" ? parte : 100 - parte);
  const [d, setD] = useState(m);
  const [guardando, empezar] = useTransition();
  const [error, setError] = useState(false);
  const [quitado, setQuitado] = useState(false);
  /** después de elegir categoría: ¿recordarla para este comercio? */
  const [oferta, setOferta] = useState<{ categoria: string; estado: "preguntando" | "listo"; texto?: string } | null>(null);

  const recordar = (categoria: string) =>
    empezar(async () => {
      const r = await recordarCategoria(m.id, categoria);
      setOferta({
        categoria, estado: "listo",
        texto: r.ok ? (r.otros ? `Recordado. También acomodé ${r.otros} gasto${r.otros === 1 ? "" : "s"} igual${r.otros === 1 ? "" : "es"}.` : "Recordado para las próximas.") : r.motivo,
      });
    });

  const cambiar = (c: CambioMovimiento) => {
    const anterior = d;
    const tipo = c.cuenta === false ? "excluido" : c.cuenta && d.tipo === "excluido" ? (m.tipo === "excluido" ? "gasto" : m.tipo) : d.tipo;
    setD({ ...d, ...c, tipo });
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
  const esGasto = ["gasto", "reintegro", "impuesto", "excluido"].includes(d.tipo);
  const noCuenta = d.tipo === "excluido";
  const compartido = d.destino === "compartido";

  const fechaUI = <FechaEditable id={m.id} fecha={m.fecha} editable={m.fuente === "manual"} mostrar={fechaCorta} />;

  const destinoUI = esGasto ? (
    <span className="inline-flex flex-col items-start">
      <select
        aria-label="Destino" value={noCuenta ? "nocuenta" : d.destino ?? "personal"}
        onChange={(e) => {
          if (e.target.value === "nocuenta") return cambiar({ cuenta: false });
          const destino = e.target.value as "personal" | "compartido";
          // lo pagó el dueño de la fila; si ya era compartido, el que pagó no cambia
          const pagadoPor = d.destino === "compartido" && destino === "compartido" ? d.pagadoPor : m.de;
          cambiar({ destino, parteMia: destino === "compartido" ? 50 : 100, pagadoPor, cuenta: true });
        }}
        className={`sel font-medium ${noCuenta ? "text-tenue" : compartido ? "text-compartido" : "text-serie-personal"}`}
      >
        <option value="personal">Personal</option>
        <option value="compartido">Compartido</option>
        <option value="nocuenta">No cuenta</option>
      </select>
      {compartido && !noCuenta && (
        <select aria-label="Reparto" value={desdeQuienMira(d.parteMia)} onChange={(e) => cambiar({ parteMia: desdeQuienMira(Number(e.target.value)) })} className="sel text-xs text-tenue">
          <option value={50}>mitad cada uno</option>
          <option value={0}>todo de {apodo}</option>
          {![50, 0].includes(desdeQuienMira(d.parteMia)) && <option value={desdeQuienMira(d.parteMia)}>tu parte {desdeQuienMira(d.parteMia)} %</option>}
        </select>
      )}
    </span>
  ) : (
    <span className="chip bg-superficie-2 text-tenue">{OTROS_TIPOS[m.tipo] ?? m.tipo}</span>
  );

  const categoriaUI = esGasto && (
    <span className="inline-flex flex-col items-start">
      <select
        aria-label="Categoría" value={d.categoria ?? SIN_CATEGORIA} disabled={m.tipo === "impuesto"}
        onChange={(e) => {
          const categoria = e.target.value;
          cambiar({ categoria });
          setOferta(m.comercio && m.fuente !== "manual" && m.fuente !== "planilla_propia" && !sinCategoria(categoria) ? { categoria, estado: "preguntando" } : null);
        }}
        className={`sel ${sinCategoria(d.categoria) ? "rounded-full bg-marca/15 font-medium text-marca" : ""} disabled:text-tenue`}
      >
        {categoriasPara(d.destino === "compartido" ? "yo" : rol, d.categoria).map((c) => <option key={c}>{c}</option>)}
      </select>
      {oferta?.estado === "preguntando" && (
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-tenue">
          ¿Siempre {oferta.categoria}?
          <button onClick={() => recordar(oferta.categoria)} className="font-medium text-marca hover:underline">Recordar</button>
          <button onClick={() => setOferta(null)} className="hover:text-tinta">Solo este</button>
        </span>
      )}
      {oferta?.estado === "listo" && <span className="mt-1 text-xs text-tenue">{oferta.texto}</span>}
    </span>
  );

  return (
    <tr className={`fila-tabla align-top transition-opacity ${guardando ? "opacity-50" : ""}`}>
      <td className="cifra hidden px-2 py-3 text-xs text-tenue sm:table-cell">{fechaUI}</td>
      <td className="px-2 py-3">
        <NombreEditable id={m.id} nombre={m.nota || nombreVisible(m.comercio) || m.descripcion} original={nombreVisible(m.comercio) || m.descripcion} editable className="font-medium" />
        <span className="block text-xs text-tenue">
          <span className="cifra sm:hidden">{fechaUI} · </span>{NOMBRES_FUENTE[m.fuente]}
          {m.descripcion.toLowerCase() !== m.comercio && ` · ${m.descripcion}`}
        </span>
        {error && <span className="block text-xs text-acento">No se pudo guardar.</span>}
        <span className="mt-1.5 -ml-1.5 flex flex-wrap items-start gap-x-2 gap-y-1 md:hidden">
          {destinoUI}
          {categoriaUI}
        </span>
      </td>
      <td className="hidden px-2 py-2 md:table-cell">{destinoUI}</td>
      <td className="hidden px-2 py-2 md:table-cell">{categoriaUI}</td>
      <td className={`cifra px-2 py-3 text-right font-medium ${noCuenta ? "text-tenue line-through" : m.monto < 0 ? "text-compartido" : ""}`}>
        {m.moneda === "USD" && <span className="block text-xs font-normal text-tenue">{plata(m.monto, "USD")}</span>}
        {plata(m.montoArs)}
      </td>
      <td className="py-2.5 text-right whitespace-nowrap">
        {esGasto && (
          <button
            aria-label={noCuenta ? "Volver a contar" : "Que no cuente"}
            title={noCuenta ? "Volver a contar" : "Que no cuente (ni tuyo ni compartido)"}
            onClick={() => cambiar({ cuenta: noCuenta })}
            className="inline-grid size-8 place-items-center rounded-full text-tenue hover:bg-superficie-2 hover:text-tinta"
          >
            {noCuenta ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
          </button>
        )}
        <button
          aria-label="Borrar" title="Borrar"
          onClick={() => {
            const nombre = d.nota || nombreVisible(m.comercio) || m.descripcion;
            if (!confirm(`¿Borrar «${nombre}»?${compartido ? " Es compartido: se borra para los dos." : ""} Lo podés recuperar desde Borrados, al final de esta página.`)) return;
            setQuitado(true);
            empezar(() => borrar(m.id));
          }}
          className="inline-grid size-8 place-items-center rounded-full text-tenue hover:bg-acento/15 hover:text-acento"
        >
          <Trash2 className="size-4" />
        </button>
      </td>
    </tr>
  );
}
