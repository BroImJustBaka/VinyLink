// @ts-check
// Archivo compartido: cambios solo por PR pequeño revisado por A.
import { defineConfig } from 'astro/config';
import { AstroPWAIntegration as AstroPWA } from '@vite-pwa/astro';

import react from '@astrojs/react';
import node from '@astrojs/node';

// PWA: @vite-pwa/astro genera /manifest.webmanifest y compila src/sw.js,
// inyectándole la lista de archivos a precargar (self.__WB_MANIFEST).
const pwa = AstroPWA({
  strategies: 'buildSW',
  filename: 'sw.js',
  injectRegister: false, // lo registra Layout.astro
  includeManifestIcons: false,
  includeManifestShortcutIcons: false,
  manifest: {
    "id": "/",
    "name": "VinyLink — Tienda de discos",
    "short_name": "VinyLink",
    "description": "Discos de vinilo, audífonos e instrumentos musicales. Compra con tarjeta, OXXO, SPEI o PayPal y pregúntale a Vinny, el asistente con IA.",
    "lang": "es-MX",
    "dir": "ltr",
    "start_url": "/?origen=app",
    "scope": "/",
    "display": "standalone",
    "orientation": "any",
    "background_color": "#f3ebdd",
    "theme_color": "#242321",
    "categories": [
      "shopping",
      "music"
    ],
    "icons": [
      {
        "src": "/iconos/icono-192.png",
        "sizes": "192x192",
        "type": "image/png",
        "purpose": "any"
      },
      {
        "src": "/iconos/icono-512.png",
        "sizes": "512x512",
        "type": "image/png",
        "purpose": "any"
      },
      {
        "src": "/iconos/icono-maskable-512.png",
        "sizes": "512x512",
        "type": "image/png",
        "purpose": "maskable"
      },
      {
        "src": "/favicon.svg",
        "sizes": "any",
        "type": "image/svg+xml",
        "purpose": "any"
      }
    ],
    "shortcuts": [
      {
        "name": "Mi carrito",
        "url": "/carrito",
        "icons": [
          {
            "src": "/iconos/icono-192.png",
            "sizes": "192x192"
          }
        ]
      },
      {
        "name": "Mis pedidos",
        "url": "/perfil",
        "icons": [
          {
            "src": "/iconos/icono-192.png",
            "sizes": "192x192"
          }
        ]
      }
    ]
  },
  buildSW: {
    swSrc: 'src/sw.js',
    globPatterns: ['_astro/*.{js,css,woff2}', 'iconos/*.png', 'favicon.{ico,svg}', 'offline.{css,js}'],
    // El panel de administración no se precarga en el teléfono del cliente.
    globIgnores: ['**/AvisosAdmin*', '**/Grafica*', '**/tooltip-graficas*', '**/links.astro*', '**/_id_.astro*', '**/jspdf*', '**/html2canvas*', '**/purify*', '**/index.es*'],
  },
});

// https://astro.build/config
export default defineConfig({
  // Dominio público: canonical, Open Graph, hreflang y sitemap.
  site: 'https://vinylink-7f.onrender.com',
  output: 'server',

  // Idiomas: español sin prefijo (/carrito) e inglés bajo /en (/en/carrito).
  i18n: {
    defaultLocale: 'es',
    locales: ['es', 'en'],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  integrations: [react(), pwa],

  // Modo middleware: server.mjs monta el SSR en Express con compresión y
  // caché de archivos estáticos (ver ese archivo).
  adapter: node({
    mode: 'middleware'
  }),

  // Dominios en los que se confía al armar la URL de cada petición. Sin esto,
  // detrás del proxy de Render Astro cree estar en http://localhost y rechaza
  // los formularios POST (login, registro, admin) con "Cross-site POST form
  // submissions are forbidden", porque el Origin del navegador no coincide.
  security: {
    allowedDomains: [
      { hostname: 'vinylink-7f.onrender.com', protocol: 'https' },
      { hostname: 'localhost' },
      { hostname: '127.0.0.1' }
    ]
  },

  build: {
    // El CSS va dentro del HTML: sin hoja de estilos que bloquee el primer
    // pintado (mejora el LCP en móvil). Comprimido pesa ~7 KB.
    inlineStylesheets: 'always'
  }
});
