// @ts-check
// Archivo compartido: cambios solo por PR pequeño revisado por A.
import { defineConfig } from 'astro/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@astrojs/react';
import node from '@astrojs/node';

/** @returns {import('astro').AstroIntegration} */
function swPrecache() {
  return {
    name: 'vinylink-sw-precache',
    hooks: {
      'astro:build:done': async ({ dir }) => {
        try {
          // dir apunta a dist/server o dist/ en adaptador node; el cliente vive en ../client o ./client
          const outDir = fileURLToPath(dir);
          const candidatos = [path.join(outDir, 'client'), path.resolve(outDir, '../client')];
          let clientDir = null;
          for (const c of candidatos) {
            try {
              await fs.access(path.join(c, '_astro'));
              clientDir = c;
              break;
            } catch {
              // probar siguiente candidato
            }
          }
          if (!clientDir) return;
          const archivos = await fs.readdir(path.join(clientDir, '_astro'));
          const excluir = /^(AvisosAdmin|Grafica|tooltip-graficas|links\.astro|_id_\.astro)/;
          const assets = archivos
            .filter((f) => /\.(js|css|woff2)$/.test(f) && !excluir.test(f))
            .map((f) => `/_astro/${f}`);
          await fs.writeFile(path.join(clientDir, 'sw-precache.json'), JSON.stringify(assets), 'utf8');
        } catch {
          // Si no existe _astro, el SW igual precarga el shell estático de public/.
        }
      },
    },
  };
}

// https://astro.build/config
export default defineConfig({
  output: 'server',
  integrations: [react(), swPrecache()],

  i18n: {
    defaultLocale: 'es',
    locales: ['es', 'en'],
    routing: {
      prefixDefaultLocale: false,
    },
  },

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
