"use client";

import { FileSpreadsheet } from "lucide-react";
import { useState, useTransition } from "react";
import { leerMiPlanilla, traerMiPlanilla, type ResumenPlanilla } from "./acciones";

const plata = (n: number) => new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(n);
const dia = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/** Subir la planilla debe / haber: primero se muestra qué se entendió, después se guarda. */
export function TraerPlanilla({ yaHay }: { yaHay: boolean }) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [r, setR] = useState<ResumenPlanilla | null>(null);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [trabajando, empezar] = useTransition();

  const enviar = (f: File, guardar: boolean) => empezar(async () => {
    setAviso(null);
    const form = new FormData();
    form.set("archivo", f);
    try {
      const res = guardar ? await traerMiPlanilla(form) : await leerMiPlanilla(form);
      if (!res.ok) { setR(null); setAviso({ ok: false, texto: res.error }); return; }
      if (guardar) { setR(null); setArchivo(null); setAviso({ ok: true, texto: `Listo: ${res.resumen.movimientos} movimientos guardados. Ya están en Resumen, Personales e Ingresos.` }); }
      else setR(res.resumen);
    } catch {
      setAviso({ ok: false, texto: "No se pudo completar. Probá de nuevo: no se duplica nada." });
    }
  });

  return (
    <details className="panel" open={Boolean(r || aviso) || undefined}>
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <FileSpreadsheet className="size-4 text-marca" />{yaHay ? "Volver a subir mi planilla" : "Traer mi planilla debe / haber"}
      </summary>
      <p className="mt-2 mb-4 text-xs leading-relaxed text-tenue">
        El Excel con día, mes, categoría, descripción, ingreso, egreso y estado. Lo de «Casa» no aparece en tus personales, porque ya está en Compartidos: solo cuenta en la tabla de tu debe y haber.
        {yaHay && " Reemplaza lo que trajiste antes, con las categorías que hayas corregido."}
      </p>
      <input type="file" accept=".xlsx" aria-label="Planilla" disabled={trabajando}
        onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ""; setArchivo(f); setR(null); if (f) enviar(f, false); }}
        className="block w-full text-sm text-tenue file:mr-3 file:rounded-full file:border-0 file:bg-superficie-2 file:px-4 file:py-2 file:text-sm file:font-medium file:text-tinta" />
      {trabajando && <p className="mt-4 text-sm text-tenue">{r ? "Guardando… puede tardar unos segundos." : "Leyendo la planilla…"}</p>}
      {aviso && <p role="status" className={`mt-4 rounded-xl px-4 py-3 text-sm ${aviso.ok ? "bg-compartido/15 text-compartido" : "bg-acento/15 text-acento"}`}>{aviso.texto}</p>}
      {r && archivo && (
        <div className="mt-4 space-y-3 rounded-xl bg-superficie-2 p-4 text-sm">
          <p>{r.movimientos} movimientos, del {dia(r.desde)} al {dia(r.hasta)}.</p>
          <dl className="space-y-1.5">
            {([["Entró", r.entro], ["Salió", r.salio], ["Te queda según la planilla", r.saldo], ["Debés de crédito (lo «pendiente»)", r.debe]] as const).map(([t, n]) => (
              <div key={t} className="flex justify-between gap-3"><dt className="text-tenue">{t}</dt><dd className="cifra font-medium">{plata(n)}</dd></div>
            ))}
          </dl>
          <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-tenue">
            {r.repetidas > 0 && <li>{r.repetidas} compras con crédito marcadas «pagado» no se suman: ya están anotadas otra vez cuando las pagaste.</li>}
            {r.pendientes.length > 0 && <li>Van a Cuotas, y cuentan como gasto desde el mes que viene: {r.pendientes.join(", ")}.</li>}
            {r.sinMonto.length > 0 && <li>Quedan afuera por no tener monto en pesos: {r.sinMonto.join(", ")}.</li>}
          </ul>
          <button disabled={trabajando} onClick={() => enviar(archivo, true)} className="btn w-full !py-3">{yaHay ? "Reemplazar" : "Guardar todo"}</button>
        </div>
      )}
    </details>
  );
}
