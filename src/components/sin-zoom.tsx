"use client";

import { useEffect } from "react";

/**
 * Que la app no haga zoom, como una app nativa. El viewport ya lo pide (maximum-scale=1,
 * user-scalable=no), pero Safari en iPhone igual deja pellizcar: acá se cortan esos gestos.
 */
export function SinZoom() {
  useEffect(() => {
    const cortar = (e: Event) => e.preventDefault();
    const dosDedos = (e: TouchEvent) => { if (e.touches.length > 1) e.preventDefault(); };
    document.addEventListener("gesturestart", cortar, { passive: false });
    document.addEventListener("gesturechange", cortar, { passive: false });
    document.addEventListener("touchmove", dosDedos, { passive: false });
    return () => {
      document.removeEventListener("gesturestart", cortar);
      document.removeEventListener("gesturechange", cortar);
      document.removeEventListener("touchmove", dosDedos);
    };
  }, []);
  return null;
}
