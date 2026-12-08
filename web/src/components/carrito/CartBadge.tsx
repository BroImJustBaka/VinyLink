// Dueño: Persona B. Hueco del TopBar: botón de carrito con contador.
// Se monta con client:only="react" porque el contador sale de localStorage
// y no existe en el servidor.
//
// Está en TODAS las páginas (vive en el TopBar), así que aquí se dispara la
// sincronización del carrito con la sesión una vez por carga de página.
import { useEffect } from "react";
import { useCartStore } from "../../stores/cart.ts";
import { rutaEnIdioma, t, type Locale } from "../../i18n/index.ts";

interface Props {
  locale?: Locale;
}

export default function CartBadge({ locale = "es" }: Props) {
  const cantidadTotal = useCartStore((s) => s.cantidadTotal());
  const tr = t(locale);

  useEffect(() => {
    useCartStore.getState().sincronizar();
  }, []);

  return (
    <a className="topbar__carrito" href={rutaEnIdioma(locale, "carrito")}>
      <span aria-hidden="true">🛒</span> <span>{tr.nav.carrito}</span>
      <span aria-live="polite">{cantidadTotal > 0 && <span className="badge">{cantidadTotal}</span>}</span>
    </a>
  );
}
