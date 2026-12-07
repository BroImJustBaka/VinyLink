// Genera los íconos PNG de la PWA a partir del diseño vectorial del disco.
//   node scripts/generar-iconos.mjs
// - icono-192.png / icono-512.png: "any" (disco con fondo transparente)
// - icono-maskable-512.png: fondo crema a sangre y disco dentro de la zona
//   segura (80 %), para que el teléfono lo recorte en círculo o squircle sin perderlo.
// - apple-touch-icon.png (180): iOS no admite transparencia.
import sharp from "sharp";
import { readFile, mkdir } from "node:fs/promises";

const CREMA = "#f3ebdd";
const disco = await readFile(new URL("../public/favicon.svg", import.meta.url));
const salida = new URL("../public/iconos/", import.meta.url);
await mkdir(salida, { recursive: true });

async function conFondo(tamano, escala, nombre) {
  const interior = Math.round(tamano * escala);
  const png = await sharp(disco, { density: 512 }).resize(interior, interior).png().toBuffer();
  await sharp({ create: { width: tamano, height: tamano, channels: 4, background: CREMA } })
    .composite([{ input: png, gravity: "center" }])
    .png({ compressionLevel: 9 })
    .toFile(new URL(nombre, salida).pathname.replace(/^\/([A-Z]:)/, "$1"));
}

for (const tamano of [192, 512]) {
  await sharp(disco, { density: 512 })
    .resize(tamano, tamano)
    .png({ compressionLevel: 9 })
    .toFile(new URL(`icono-${tamano}.png`, salida).pathname.replace(/^\/([A-Z]:)/, "$1"));
}
await conFondo(512, 0.72, "icono-maskable-512.png");
await conFondo(180, 0.86, "apple-touch-icon.png");
console.log("Íconos generados en public/iconos/");
