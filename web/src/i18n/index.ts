// Idiomas de la tienda (es / en). Todo sale de la URL:
//   /carrito     → español (idioma por defecto, sin prefijo)
//   /en/carrito  → inglés
// El middleware lee el idioma y lo deja en `Astro.locals.locale`; las islas de
// React lo reciben como prop `locale`.
import { es, type Mensajes } from "./es.ts";
import { en } from "./en.ts";

export type Locale = "es" | "en";

const MENSAJES: Record<Locale, Mensajes> = { es, en };

// Textos del idioma pedido: t("en").carrito.titulo → "Cart"
export const t = (locale: Locale): Mensajes => MENSAJES[locale];

// "/en/carrito" → "en"; cualquier otra ruta → "es"
export const idiomaDeRuta = (pathname: string): Locale => (/^\/en(\/|$)/.test(pathname) ? "en" : "es");

// "/en/carrito" → "/carrito"; "/en" → "/"; "/carrito" se queda igual
export const quitarPrefijoIdioma = (pathname: string): string => pathname.replace(/^\/en(?=\/|$)/, "") || "/";

// Arma un enlace interno: ("en", "carrito") → "/en/carrito"; ("es", "") → "/"
export function rutaEnIdioma(locale: Locale, ruta = ""): string {
  const limpia = ruta.replace(/^\/+/, "");
  const prefijo = locale === "en" ? "/en" : "";
  return limpia ? `${prefijo}/${limpia}` : prefijo || "/";
}

// La página actual en otro idioma, conservando ?q= y demás parámetros.
export const cambiarIdiomaUrl = (url: URL, destino: Locale): string =>
  rutaEnIdioma(destino, quitarPrefijoIdioma(url.pathname)) + url.search;
