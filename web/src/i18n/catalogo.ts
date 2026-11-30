// Traducciones opcionales para los datos semilla del catálogo cuando se navega en inglés.
// Si un producto o categoría es nuevo (creado en /admin), se devuelve el texto original sin cambios.
import type { Locale } from "./index.ts";

const TEXTOS_EN: Record<string, string> = {
  // Categorías semilla
  "Audífonos": "Headphones",
  "Audífonos y auriculares para todo tipo de escucha": "Headphones and earbuds for every listening style",
  "Instrumentos": "Instruments",
  "Instrumentos musicales para todos los niveles": "Musical instruments for all skill levels",
  "Discos": "Vinyl & Records",
  "Vinilos y discos de edición física": "Vinyl records and physical editions",

  // Productos semilla
  "Audífonos Bluetooth": "Bluetooth Headphones",
  "Inalámbricos, cancelación de ruido": "Wireless, active noise cancellation",
  "Audífonos de estudio": "Studio Headphones",
  "Over-ear, respuesta plana para mezcla": "Over-ear, flat response for mixing",
  "Earbuds inalámbricos": "Wireless Earbuds",
  "Estuche de carga, resistentes al sudor": "Charging case, sweat-resistant",
  "Guitarra acústica": "Acoustic Guitar",
  "Cuerdas de acero, cuerpo de caoba": "Steel strings, mahogany body",
  "Teclado digital 61 teclas": "61-Key Digital Keyboard",
  "5 octavas, con altavoces integrados": "5 octaves, built-in speakers",
  "Batería electrónica": "Electronic Drum Kit",
  "8 pads, con módulo de sonidos": "8 pads with sound module",
  'Vinilo "Abbey Road"': '"Abbey Road" Vinyl',
  "Edición remasterizada 180g": "180g remastered edition",
  'Vinilo "Thriller"': '"Thriller" Vinyl',
  "Reedición de aniversario": "Anniversary reissue",
};

export function traducirTextoCatalogo(texto: string, locale: Locale): string {
  if (locale === "es") return texto;
  return TEXTOS_EN[texto] ?? texto;
}

export function traducirCategoria<T extends { nombre: string; descripcion?: string }>(cat: T, locale: Locale): T {
  if (locale === "es") return cat;
  return {
    ...cat,
    nombre: traducirTextoCatalogo(cat.nombre, locale),
    ...(cat.descripcion !== undefined ? { descripcion: traducirTextoCatalogo(cat.descripcion, locale) } : {}),
  };
}

export function traducirProducto<T extends { nombre: string; descripcion?: string }>(prod: T, locale: Locale): T {
  if (locale === "es") return prod;
  return {
    ...prod,
    nombre: traducirTextoCatalogo(prod.nombre, locale),
    ...(prod.descripcion !== undefined ? { descripcion: traducirTextoCatalogo(prod.descripcion, locale) } : {}),
  };
}
