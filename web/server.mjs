// Servidor de producción de la web:  npm start  (después de npm run build)
import express from "express";
import compression from "compression";
import { fileURLToPath } from "node:url";
import { handler as ssr } from "./dist/server/entry.mjs";

const cliente = fileURLToPath(new URL("./dist/client/", import.meta.url));
const app = express();
app.disable("x-powered-by");
app.set("trust proxy", true);
app.use(compression());

app.use("/_astro", express.static(`${cliente}_astro`, { immutable: true, maxAge: "1y", index: false }));
app.use("/.well-known", express.static(`${cliente}.well-known`, { dotfiles: "allow", index: false, maxAge: "1h" }));
app.use(
  express.static(cliente, {
    index: false,
    maxAge: "1d",
    setHeaders(res, ruta) {
      if (/[\\/](sw\.js|sw-precache\.json|manifest\.webmanifest)$/.test(ruta)) {
        res.setHeader("Cache-Control", "no-cache");
      }
    },
  })
);
app.use(ssr);

const puerto = Number(process.env.PORT ?? 4321);
const host = process.env.HOST ?? "0.0.0.0";
app.listen(puerto, host, () => {
  console.log(`VinyLink web en http://${host === "0.0.0.0" ? "localhost" : host}:${puerto}`);
  if (process.env.PRECALENTAR !== "0") precalentar(`http://127.0.0.1:${puerto}`);
});

async function precalentar(base) {
  try {
    const html = await (await fetch(`${base}/`)).text();
    const urls = new Set(
      [...html.matchAll(/\/img\?u=[^"\s,]+/g)].map((m) => m[0].replaceAll("&amp;", "&"))
    );
    for (const ruta of urls) await fetch(base + ruta).then((r) => r.arrayBuffer()).catch(() => {});
    console.log(`Imágenes precalentadas: ${urls.size}`);
  } catch (error) {
    console.warn("No se pudieron precalentar las imágenes:", error.message);
  }
}
