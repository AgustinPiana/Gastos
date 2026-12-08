import { ArrowDownLeft, ArrowUpRight } from "lucide-react";
import { io } from "next/cache";
import { Suspense } from "react";
import { apodoPareja } from "@/lib/config";
import { filasDeSaldo, hayPlanilla } from "@/lib/repositorio";
import { calcularSaldo } from "@/lib/saldo";
import { NOMBRES_FUENTE } from "@/lib/tipos";
import { BotonSaldar, FormularioGasto, FormularioPlanilla } from "./formularios";

export const metadata = { title: "Compartido · Linguini" };

import { plata } from "@/components/ui";
const fechaCorta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`;

export default function Compartido() {
  return (
    <Suspense fallback={<p className="mt-6 text-tenue">Cargando…</p>}>
      <Cuenta />
    </Suspense>
  );
}

async function Cuenta() {
  await io(); // la base (PGlite) lee la hora: se consulta en cada request, no al prerenderizar
  const apodo = apodoPareja();
  const [s, conPlanilla] = await Promise.all([filasDeSaldo().then(calcularSaldo), hayPlanilla()]);
  const ars = Math.round(s.ars);
  const usd = Math.round(s.usd * 100) / 100;
  const aMano = ars === 0 && usd === 0;

  return (
    <div className="space-y-4">
      <section className={`panel relative overflow-hidden ${aMano ? "" : ars >= 0 ? "bg-linear-to-br from-compartido/20 to-superficie" : "bg-linear-to-br from-acento/20 to-superficie"}`}>
        <p className="text-sm font-medium text-tenue">Cuenta con {apodo}</p>
        <p className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">
          {aMano ? "Están a mano" : ars > 0 ? <>{apodo} te debe <span className="cifra text-compartido">{plata(ars)}</span></> : ars < 0 ? <>Le debés <span className="cifra text-acento">{plata(-ars)}</span></> : null}
        </p>
        {usd !== 0 && (
          <p className={`${ars === 0 ? "mt-2 text-3xl font-semibold tracking-tight sm:text-5xl" : "mt-2 text-lg"}`}>
            {usd > 0 ? `${ars === 0 ? `${apodo} te debe ` : "y "}` : `${ars === 0 ? "Le debés " : "y le debés "}`}
            <span className={`cifra ${usd > 0 ? "text-compartido" : "text-acento"}`}>{plata(Math.abs(usd), "USD")}</span>
          </p>
        )}
        {!aMano && <BotonSaldar />}
        <p className="mt-6 max-w-2xl text-xs leading-relaxed text-tenue">
          Suma lo compartido que pagó cada uno y lo que se transfirieron.
          {s.corte && <> Lo anterior al {fechaCorta(s.corte)} viene de la planilla vieja ({plata(s.inicial)} {s.inicial >= 0 ? "a tu favor" : `a favor de ${apodo}`}).</>}
          {" "}Cuando {apodo} te transfiere por Mercado Pago, al importar el resumen se descuenta solo; si apretaste «Saldamos» antes, no se cuenta dos veces.
        </p>
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-[3fr_2fr]">
        <div className="panel min-w-0">
          <h2 className="titulo-panel">Movimientos de la cuenta{s.corte && " desde la planilla"}</h2>
          {s.detalle.length === 0 ? (
            <p className="text-sm text-tenue">Nada todavía.</p>
          ) : (
            <ul className="text-sm">
              {s.detalle.slice(0, 80).map((f) => {
                const suma = f.aporte > 0;
                const Icono = suma ? ArrowUpRight : ArrowDownLeft;
                return (
                  <li key={f.id} className="fila-tabla flex items-center gap-3 py-3">
                    <span className={`grid size-9 shrink-0 place-items-center rounded-full ${suma ? "bg-compartido/15 text-compartido" : "bg-acento/15 text-acento"}`}>
                      <Icono className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{f.descripcion}</span>
                      <span className="block truncate text-xs text-tenue">
                        {fechaCorta(f.fecha)} · {f.tipo === "pago_pareja"
                          ? f.monto > 0 ? "le pasaste plata" : `${apodo} te pasó plata`
                          : `${f.pagadoPor === "yo" ? "pagaste vos" : `pagó ${apodo}`} · ${f.parteMia === 50 ? "mitad cada uno" : f.parteMia === 100 ? "todo tuyo" : f.parteMia === 0 ? `todo de ${apodo}` : `tu parte ${f.parteMia} %`}`}
                        {" · "}{NOMBRES_FUENTE[f.fuente]}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className={`cifra block font-medium ${suma ? "text-compartido" : ""}`}>{suma ? "+" : "−"}{plata(Math.abs(f.aporte))}</span>
                      {f.tipo !== "pago_pareja" && <span className="cifra block text-xs text-tenue">de {plata(Math.abs(f.montoArs))}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-3 text-xs text-tenue">
            <span className="text-compartido">+</span> suma a lo que {apodo} te debe; − resta.
          </p>
        </div>

        <div className="min-w-0 space-y-4">
          <div className="panel">
            <h2 className="mb-1 text-sm font-semibold">Cargar un gasto a mano</h2>
            <p className="mb-5 text-xs text-tenue">Lo que pagó {apodo}, lo que fue en efectivo o lo que no aparece en ningún resumen.</p>
            <FormularioGasto apodo={apodo} />
          </div>
          <div className="panel">
            <h2 className="mb-1 text-sm font-semibold">{conPlanilla ? "Volver a importar la planilla vieja" : "Importar la planilla vieja"}</h2>
            <p className="mb-5 text-xs text-tenue">
              Trae el historial de la planilla de Google como saldo inicial. Tiene que estar compartida como «cualquier persona con el link puede ver».
              {conPlanilla && " Reemplaza lo importado antes: no duplica."}
            </p>
            <FormularioPlanilla />
          </div>
        </div>
      </section>
    </div>
  );
}
