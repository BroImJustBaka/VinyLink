// Dueño: Persona A. Migrado de front/src/components/ContextSection.jsx.
// Vista rápida del carrito en la home. Es una isla client:only="react"
// porque el carrito vive en localStorage y no existe en el servidor;
// mientras carga, index.astro muestra un skeleton como fallback.
import { useCartStore } from "../../stores/cart.ts";
import { rutaEnIdioma, t, type Locale } from "../../i18n/index.ts";
import { dinero } from "../../lib/formato.ts";

interface Props {
  locale?: Locale;
}

export default function ContextSection({ locale = "es" }: Props) {
  const items = useCartStore((s) => s.items);
  const total = useCartStore((s) => s.total());
  const tr = t(locale);

  return (
    <div className="context-card">
      <strong>{tr.home.vistaRapida}</strong>
      {items.length === 0 ? (
        <p className="muted">{tr.home.carritoVacio}</p>
      ) : (
        <p className="muted">
          {tr.home.productosEnCarrito(items.length, dinero(total, locale))} ·{" "}
          <a className="btn btn--link" href={rutaEnIdioma(locale, "carrito")}>
            {tr.home.verCarrito}
          </a>
        </p>
      )}
    </div>
  );
}
