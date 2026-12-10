import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_ACCESO, estadoDeToken, SOLO_TITULAR } from "./lib/acceso";

export async function proxy(request: NextRequest) {
  const rol = await estadoDeToken(request.cookies.get(COOKIE_ACCESO)?.value);
  if (!rol) return NextResponse.redirect(new URL("/entrar", request.url));
  const ruta = request.nextUrl.pathname;
  // entró con la contraseña compartida: primero tiene que decir quién es
  if (rol === "elegir") return ruta === "/quien" ? NextResponse.next() : NextResponse.redirect(new URL("/quien", request.url));
  if (rol === "pareja" && SOLO_TITULAR.some((r) => ruta === r || ruta.startsWith(`${r}/`))) {
    return NextResponse.redirect(new URL("/", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // todo menos la pantalla de entrada y los archivos estáticos
  matcher: ["/((?!entrar|_next/static|_next/image|favicon.ico|icon.svg|apple-icon|apple-touch-icon|icono-|manifest.webmanifest).*)"],
};
