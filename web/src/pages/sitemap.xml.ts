// sitemap.xml generado en cada petición: el catálogo cambia desde el panel,
// así que @astrojs/sitemap (que solo ve rutas fijas al compilar) no alcanza.
import type { APIRoute } from "astro";
import { graphqlServer } from "../lib/graphql";

const QUERY = `query Sitemap { categorias { id productos { id } } }`;

export const GET: APIRoute = async ({ cookies, site }) => {
  const { categorias } = await graphqlServer(cookies, QUERY);
  const rutas = [
    "",
    ...categorias.flatMap((c: { id: string; productos: { id: string }[] }) => [
      `categoria/${c.id}`,
      ...c.productos.map((p) => `producto/${p.id}`),
    ]),
  ];
  const urls = rutas
    .flatMap((r) => [`/${r}`, r ? `/en/${r}` : "/en"])
    .map((r) => `  <url><loc>${new URL(r, site).href}</loc></url>`)
    .join("\n");
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
    { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "max-age=3600" } }
  );
};
