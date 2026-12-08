import { FormularioEntrar } from "./formulario";

export const metadata = { title: "Entrar · Linguini" };

export default function Entrar() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center py-10">
      <div className="panel !p-8">
        <span className="grid size-12 place-items-center rounded-2xl bg-marca text-2xl font-black text-sobre-marca">L</span>
        <h1 className="mt-6 text-2xl font-semibold tracking-tight">Linguini</h1>
        <p className="mt-1 text-sm text-tenue">Gastos de la casa.</p>
        <FormularioEntrar />
      </div>
    </div>
  );
}
