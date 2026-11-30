// Service Worker de VinyLink (PWA).
//
// Ciclo:
//  - install: precache del shell (HTML, CSS, JS, manifest e íconos) + bundles
//    construidos en /sw-precache.json + self.skipWaiting().
//  - activate: limpieza de versiones anteriores de caché + self.clients.claim().
//  - fetch:
//      · Cache-first para assets (/_astro/*, /img, /imagenes/*, /iconos/*, CSS, JS, fuentes).
//      · Network-first para catálogo y fichas visitadas (/, /en, /categoria/*, /buscar, /carrito):
//        guarda cada visita en caché y, sin red, devuelve la versión guardada.
//      · Respaldo /offline.html cuando no hay red ni copia guardada.
//      · Nunca cachea rutas privadas (/api/*, /admin/*, /checkout, /pedido, /perfil, /login, etc.).

const VERSION = "vinylink-v5";
const SHELL = `${VERSION}-shell`;
const ASSETS = `${VERSION}-assets`;
const PAGINAS = `${VERSION}-paginas`;

const PRECARGA = [
  "/offline.html",
  "/offline.css",
  "/offline.js",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/favicon.ico",
  "/iconos/icono-192.png",
  "/iconos/icono-512.png",
  "/iconos/icono-maskable-512.png",
  "/iconos/apple-touch-icon.png",
];

const MAXIMO_ASSETS = 120;
const MAXIMO_PAGINAS = 40;
const PRIVADAS = /^\/(?:en\/)?(api|admin|checkout|pedido|perfil|logout|login|registro|olvide|restablecer|pago)(\/|$)/;

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL);
      await shell.addAll(PRECARGA);

      // En producción, precarga también los bundles JS/CSS/fuentes de Astro.
      try {
        const res = await fetch("/sw-precache.json", { cache: "no-store" });
        if (res.ok) {
          const extras = await res.json();
          if (Array.isArray(extras) && extras.length > 0) {
            await shell.addAll(extras);
          }
        }
      } catch {
        /* En modo dev no existe sw-precache.json */
      }

      // Precarga optimista de la portada en es/en (si el backend responde).
      const paginas = await caches.open(PAGINAS);
      await Promise.allSettled(
        ["/", "/en"].map(async (ruta) => {
          const r = await fetch(ruta);
          if (r.ok && !r.redirected) await paginas.put(ruta, r);
        })
      );

      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    (async () => {
      const nombres = await caches.keys();
      await Promise.all(nombres.filter((n) => !n.startsWith(VERSION)).map((n) => caches.delete(n)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("message", (evento) => {
  if (evento.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

async function recortar(nombre, maximo) {
  const cache = await caches.open(nombre);
  const llaves = await cache.keys();
  for (const llave of llaves.slice(0, Math.max(0, llaves.length - maximo))) {
    await cache.delete(llave);
  }
}

async function buscarPaginaGuardada(url) {
  const cache = await caches.open(PAGINAS);
  const exacta = await cache.match(url.href);
  if (exacta) return exacta;
  // Si se abre la PWA instalada con /?origen=app, coincide con la portada guardada en /.
  if ((url.pathname === "/" || url.pathname === "/en") && url.searchParams.has("origen")) {
    const base = await cache.match(url.pathname);
    if (base) return base;
  }
  return undefined;
}

// Network-first para páginas públicas del catálogo y fichas.
async function redPrimeroPagina(peticion, url) {
  const cache = await caches.open(PAGINAS);
  try {
    const respuesta = await fetch(peticion);
    if (respuesta.ok && !respuesta.redirected) {
      await cache.put(peticion, respuesta.clone());
      recortar(PAGINAS, MAXIMO_PAGINAS);
      return respuesta;
    }
    if (respuesta.status >= 500) {
      const guardada = await buscarPaginaGuardada(url);
      if (guardada) return guardada;
      // Backend caído y sin copia guardada: mismo respaldo que sin red.
      const respaldo = await caches.match("/offline.html");
      if (respaldo) return respaldo;
    }
    return respuesta;
  } catch {
    const guardada = await buscarPaginaGuardada(url);
    if (guardada) return guardada;
    return (await caches.match("/offline.html")) ?? Response.error();
  }
}

// Network-only con respaldo offline.html para rutas privadas.
async function paginaPrivadaConRespaldo(peticion) {
  try {
    return await fetch(peticion);
  } catch {
    return (await caches.match("/offline.html")) ?? Response.error();
  }
}

function marcadorOffline() {
  return new Response(
    '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300" viewBox="0 0 300 300">' +
      '<rect width="100%" height="100%" fill="#e9e4dc"/>' +
      '<circle cx="150" cy="150" r="60" fill="#cfc6b8"/></svg>',
    {
      headers: {
        "Content-Type": "image/svg+xml",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    }
  );
}

// Cache-first para assets estáticos e imágenes del catálogo.
async function primeroCacheAsset(peticion, url) {
  const guardada = await caches.match(peticion);
  if (guardada) return guardada;

  try {
    const respuesta = await fetch(peticion);
    if (respuesta.ok && !/no-store/.test(respuesta.headers.get("Cache-Control") ?? "")) {
      const cache = await caches.open(ASSETS);
      await cache.put(peticion, respuesta.clone());
      recortar(ASSETS, MAXIMO_ASSETS);
    }
    return respuesta;
  } catch {
    // Si cambia el tamaño de pantalla offline y pide otra anchura de /img?u=..., reutiliza la foto ya guardada.
    if (url.pathname === "/img") {
      const origen = url.searchParams.get("u");
      if (origen) {
        const cache = await caches.open(ASSETS);
        const llaves = await cache.keys();
        for (const req of llaves) {
          const uReq = new URL(req.url);
          if (uReq.pathname === "/img" && uReq.searchParams.get("u") === origen) {
            const match = await cache.match(req);
            if (match) return match;
          }
        }
      }
      return marcadorOffline();
    }
    if (url.pathname.startsWith("/imagenes/")) return marcadorOffline();
    return Response.error();
  }
}

function esAsset(pathname) {
  return (
    pathname.startsWith("/_astro/") ||
    pathname === "/img" ||
    pathname.startsWith("/imagenes/") ||
    pathname.startsWith("/iconos/") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/offline.html" ||
    pathname === "/offline.css" ||
    pathname === "/offline.js" ||
    pathname === "/favicon.svg" ||
    pathname === "/favicon.ico" ||
    /\.(woff2?|svg|png|jpe?g|webp|css|js)$/.test(pathname)
  );
}

self.addEventListener("fetch", (evento) => {
  const peticion = evento.request;
  if (peticion.method !== "GET") return;
  const url = new URL(peticion.url);
  if (url.origin !== self.location.origin) return;

  if (peticion.mode === "navigate") {
    evento.respondWith(
      PRIVADAS.test(url.pathname) ? paginaPrivadaConRespaldo(peticion) : redPrimeroPagina(peticion, url)
    );
    return;
  }

  if (PRIVADAS.test(url.pathname)) return;

  if (esAsset(url.pathname)) {
    evento.respondWith(primeroCacheAsset(peticion, url));
  }
});
