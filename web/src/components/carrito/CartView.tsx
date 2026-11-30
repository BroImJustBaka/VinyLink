// Dueño: Persona B. Migrado de front/src/views/CartView.jsx.
// Isla React (client:only) porque el carrito vive en el navegador.
import { useCartStore } from "../../stores/cart.ts";
import { imagen } from "../../lib/imagen.ts";
import { dinero } from "../../lib/formato.ts";
import { rutaEnIdioma, t, type Locale } from "../../i18n/index.ts";
import { traducirTextoCatalogo } from "../../i18n/catalogo.ts";

interface Props {
  locale?: Locale;
}

export default function CartView({ locale = "es" }: Props) {
  const items = useCartStore((s) => s.items);
  const total = useCartStore((s) => s.total());
  const sincronizado = useCartStore((s) => s.sincronizado);
  const error = useCartStore((s) => s.error);
  const cambiarCantidad = useCartStore((s) => s.cambiarCantidad);
  const quitarProducto = useCartStore((s) => s.quitarProducto);
  const tr = t(locale);
  const homeUrl = rutaEnIdioma(locale, "");

  if (items.length === 0) {
    return (
      <section>
        <h2>{tr.carrito.titulo}</h2>
        {!sincronizado ? (
          <p className="muted">{tr.carrito.cargando}</p>
        ) : (
          <p className="muted">
            {tr.carrito.vacio} <a href={homeUrl}>{tr.carrito.seguirComprando}</a>
          </p>
        )}
        {error && <p className="error-box">{error}</p>}
      </section>
    );
  }

  return (
    <section>
      <h2>{tr.carrito.titulo}</h2>

      {error && (
        <div className="error-box">
          <p>{error}</p>
        </div>
      )}

      <ul className="cart-list">
        {items.map((item) => {
          const nombre = traducirTextoCatalogo(item.nombre, locale);
          return (
            <li key={item.id} className="cart-item">
              <img src={imagen(item.imagen, 128)} alt={nombre} width={64} height={64} loading="lazy" />
              <div className="cart-item__info">
                <strong>{nombre}</strong>
                <span className="muted">
                  {dinero(item.precio, locale)} {tr.carrito.porUnidad}
                </span>
              </div>

              <input
                type="number"
                min="1"
                value={item.cantidad}
                aria-label={tr.carrito.cantidadDe(nombre)}
                onChange={(e) => {
                  const n = parseInt(e.target.value, 10);
                  if (!Number.isNaN(n)) cambiarCantidad(item.id, n);
                }}
              />

              <span className="precio">{dinero(item.precio * item.cantidad, locale)}</span>

              <button className="btn btn--link" onClick={() => quitarProducto(item.id)}>
                {tr.carrito.quitar}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="cart-total">
        <strong>
          {tr.carrito.total}: {dinero(total, locale)}
        </strong>
      </div>

      <div className="cart-acciones">
        <a className="btn" href={homeUrl}>
          {tr.carrito.seguirComprando}
        </a>
        <a className="btn btn--primario" href={rutaEnIdioma(locale, "checkout")}>
          {tr.carrito.irCheckout}
        </a>
      </div>
    </section>
  );
}
