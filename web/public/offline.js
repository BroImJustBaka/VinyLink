(async function () {
  const esIngles =
    location.pathname === "/en" ||
    location.pathname.startsWith("/en/") ||
    (!location.pathname.startsWith("/") && navigator.language?.startsWith("en"));

  const textos = esIngles
    ? {
        lang: "en",
        docTitle: "Offline · VinyLink",
        titulo: "You are offline",
        mensaje:
          "This page isn't saved on your device. Check your internet connection; your cart is still saved here.",
        reintentar: "Try again",
        inicio: "Go to home",
        inicioHref: "/en",
        guardadas: "Saved catalog pages you can browse offline",
      }
    : {
        lang: "es",
        docTitle: "Sin conexión · VinyLink",
        titulo: "Estás sin conexión",
        mensaje:
          "Esta página no está guardada en tu dispositivo. Revisa tu conexión a internet; tu carrito sigue guardado aquí.",
        reintentar: "Reintentar",
        inicio: "Ir al inicio",
        inicioHref: "/",
        guardadas: "Catálogo guardado que puedes ver sin red",
      };

  document.documentElement.lang = textos.lang;
  document.title = textos.docTitle;
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setText("off-titulo", textos.titulo);
  setText("off-mensaje", textos.mensaje);
  setText("off-reintentar", textos.reintentar);
  setText("off-guardadas-titulo", textos.guardadas);

  const btnInicio = document.getElementById("off-inicio");
  if (btnInicio) {
    btnInicio.textContent = textos.inicio;
    btnInicio.setAttribute("href", textos.inicioHref);
  }

  const btnReintentar = document.getElementById("off-reintentar");
  btnReintentar?.addEventListener("click", () => location.reload());

  if (!("caches" in window)) return;
  try {
    const nombres = await caches.keys();
    const paginasKey = nombres.find((n) => n.endsWith("-paginas"));
    if (!paginasKey) return;
    const cache = await caches.open(paginasKey);
    const reqs = await cache.keys();
    const lista = document.getElementById("off-lista");
    const seccion = document.getElementById("off-guardadas");
    if (!lista || !seccion || reqs.length === 0) return;

    const vistas = new Set();
    for (const req of reqs) {
      const url = new URL(req.url);
      const ruta = url.pathname + url.search;
      if (vistas.has(ruta)) continue;
      vistas.add(ruta);

      let etiqueta = ruta;
      try {
        const res = await cache.match(req);
        if (res) {
          const html = await res.text();
          const m = html.match(/<title>([^<]+)<\/title>/i);
          if (m?.[1]) etiqueta = new DOMParser().parseFromString(m[1], "text/html").documentElement.textContent.trim();
        }
      } catch {
        /* Usar ruta como etiqueta */
      }

      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = ruta;
      a.textContent = `${etiqueta} (${ruta})`;
      li.appendChild(a);
      lista.appendChild(li);
    }
    if (vistas.size > 0) seccion.hidden = false;
  } catch {
    /* Sin acceso a Cache API */
  }
})();
