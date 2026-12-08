// Isla de la ficha de producto: elegir cantidad y agregar al carrito.
import { useState } from "react";
import { useCartStore } from "../../stores/cart.ts";
import type { ProductoVista } from "../../lib/tipos.ts";
import { rutaEnIdioma, t, type Locale } from "../../i18n/index.ts";

interface Props {
  producto: ProductoVista;
  locale?: Locale;
}

export default function ComprarProducto({ producto, locale = "es" }: Props) {
  const [cantidad, setCantidad] = useState(1);
  const [aviso, setAviso] = useState("");
  const agregarProducto = useCartStore((s) => s.agregarProducto);
  const tr = t(locale);
  const agotado = producto.stock === 0;

  return (
    <div className="ficha__compra">
      {!agotado && (
        <div className="modal__cantidad">
          <label htmlFor="cantidad-ficha">{tr.producto.cantidad}</label>
          <input
            id="cantidad-ficha"
            type="number"
            min="1"
            max={producto.stock}
            value={cantidad}
            onChange={(e) => setCantidad(Math.max(1, Math.min(producto.stock, Number(e.target.value) || 1)))}
          />
        </div>
      )}
      <button
        type="button"
        className="btn btn--primario"
        disabled={agotado}
        onClick={() => {
          agregarProducto(producto, cantidad);
          setAviso(tr.producto.agregadoToast(cantidad, producto.nombre));
        }}
      >
        {agotado ? tr.producto.sinStock : tr.producto.agregar}
      </button>
      <p className="muted" role="status">
        {aviso}
        {aviso && <a href={rutaEnIdioma(locale, "carrito")}>{tr.home.verCarrito}</a>}
      </p>
    </div>
  );
}
