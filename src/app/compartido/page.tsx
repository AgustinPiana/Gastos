import { io } from "next/cache";
import { Suspense } from "react";
import { apodoPareja } from "@/lib/config";
import { filasDeSaldo, hayPlanilla } from "@/lib/repositorio";
import { calcularSaldo } from "@/lib/saldo";
import { NOMBRES_FUENTE } from "@/lib/tipos";
import { BotonSaldar, FormularioGasto, FormularioPlanilla } from "./formularios";

export const metadata = { title: "Compartido · Linguini" };

const plata = (n: number, moneda = "ARS") =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: moneda, maximumFractionDigits: moneda === "ARS" ? 0 : 2 }).format(n);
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
    <div className="space-y-16">
      <section className="mt-6">
        <h1 className="text-sm text-tenue">Cuenta con {apodo}</h1>
        <p className="mt-2 text-4xl font-semibold tracking-tight sm:text-5xl">
          {aMano ? "Están a mano" : ars > 0 ? <>{apodo} te debe <span className="cifra">{plata(ars)}</span></> : ars < 0 ? <>Le debés <span className="cifra">{plata(-ars)}</span></> : null}
        </p>
        {usd !== 0 && (
          <p className={`${ars === 0 ? "mt-2 text-4xl font-semibold tracking-tight" : "mt-2 text-lg"}`}>
            {usd > 0 ? `${ars === 0 ? `${apodo} te debe ` : "y "}` : `${ars === 0 ? "Le debés " : "y le debés "}`}
            <span className="cifra">{plata(Math.abs(usd), "USD")}</span>
          </p>
        )}
        {!aMano && <BotonSaldar />}
        <p className="mt-6 max-w-2xl text-sm text-tenue">
          Suma lo compartido que pagó cada uno y lo que se transfirieron.
          {s.corte && <> Lo anterior al {fechaCorta(s.corte)} viene de la planilla vieja.</>}
          {" "}Cuando {apodo} te transfiere por Mercado Pago, al importar el resumen se descuenta solo; si apretaste «Saldamos» antes, no se cuenta dos veces.
        </p>
      </section>

      <section className="grid grid-cols-1 gap-16 lg:grid-cols-[3fr_2fr]">
        <div className="min-w-0">
          <h2 className="mb-4 text-sm font-medium">Movimientos de la cuenta{s.corte && " desde la planilla"}</h2>
          {s.detalle.length === 0 ? (
            <p className="text-sm text-tenue">Nada todavía.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-linea text-left text-xs text-tenue">
                  <th className="py-2 pr-4 font-normal">Fecha</th>
                  <th className="py-2 font-normal">Qué</th>
                  <th className="py-2 pl-4 text-right font-normal">Total</th>
                  <th className="py-2 pl-4 text-right font-normal">Cuenta</th>
                </tr>
              </thead>
              <tbody>
                {s.detalle.slice(0, 80).map((f) => (
                  <tr key={f.id} className="border-b border-linea/60 align-top">
                    <td className="cifra py-2 pr-4 text-tenue">{fechaCorta(f.fecha)}</td>
                    <td className="py-2">
                      {f.descripcion}
                      <span className="block text-xs text-tenue">
                        {f.tipo === "pago_pareja"
                          ? f.monto > 0 ? `Le pasaste plata` : `${apodo} te pasó plata`
                          : `${f.pagadoPor === "yo" ? "Pagaste vos" : `Pagó ${apodo}`} · ${f.parteMia === 50 ? "mitad cada uno" : f.parteMia === 100 ? "todo tuyo" : f.parteMia === 0 ? `todo de ${apodo}` : `tu parte ${f.parteMia} %`}`}
                        {" · "}{NOMBRES_FUENTE[f.fuente]}
                      </span>
                    </td>
                    <td className="cifra py-2 pl-4 text-right text-tenue">{plata(Math.abs(f.montoArs))}</td>
                    <td className={`cifra py-2 pl-4 text-right ${f.aporte > 0 ? "text-compartido" : ""}`}>
                      {f.aporte > 0 ? "+" : "−"}{plata(Math.abs(f.aporte))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="mt-3 text-xs text-tenue">
            <span className="text-compartido">+</span> suma a lo que {apodo} te debe; − resta.
          </p>
          {s.corte && (
            <p className="mt-1 text-xs text-tenue">Saldo que traía la planilla vieja: {plata(s.inicial)} {s.inicial >= 0 ? "a tu favor" : `a favor de ${apodo}`}.</p>
          )}
        </div>

        <div className="min-w-0 space-y-14">
          <div>
            <h2 className="mb-1 text-sm font-medium">Cargar un gasto a mano</h2>
            <p className="mb-4 text-xs text-tenue">Lo que pagó {apodo}, lo que fue en efectivo o lo que no aparece en ningún resumen.</p>
            <FormularioGasto apodo={apodo} />
          </div>
          <div>
            <h2 className="mb-1 text-sm font-medium">{conPlanilla ? "Volver a importar la planilla vieja" : "Importar la planilla vieja"}</h2>
            <p className="mb-4 text-xs text-tenue">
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
