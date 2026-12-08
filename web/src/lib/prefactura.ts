// Prefactura en PDF del checkout: lo mismo que el panel "Tu pedido", más folio,
// fecha y datos de la tienda y del cliente. Se genera en el navegador.
import { dinero, fechaHora } from "./formato.ts";
import { t, type Locale } from "../i18n/index.ts";
import type { Cotizacion, Direccion, UsuarioSesion } from "./tipos.ts";

export interface DatosTienda {
  nombreTienda: string;
  emailContacto: string;
}

interface Prefactura {
  tienda: DatosTienda;
  user: UsuarioSesion | null;
  envio: Direccion;
  cotizacion: Cotizacion;
  renglones: { nombre: string; cantidad: number; precio: number }[];
  locale: Locale;
}

export async function descargarPrefactura({ tienda, user, envio, cotizacion, renglones, locale }: Prefactura) {
  const { jsPDF } = await import("jspdf"); // solo se descarga al pedir el PDF
  const ch = t(locale).checkout;
  const pf = ch.prefactura;
  const pdf = new jsPDF({ format: "letter" }); // 216 × 279 mm
  const IZQ = 18;
  const DER = 198;
  const ahora = new Date();
  // Folio informativo: fecha y hora hasta el segundo. No se guarda en la base.
  // "sv-SE" da AAAA-MM-DD hh:mm:ss; misma zona horaria que la fecha impresa.
  const folio = `PF-${ahora.toLocaleString("sv-SE", { timeZone: "America/Mexico_City" }).replace(/\D/g, "")}`;
  let y = 20;

  const salto = (alto: number) => {
    y += alto;
    if (y > 262) {
      pdf.addPage();
      y = 20;
    }
  };
  const texto = (s: string, x = IZQ, derecha = false) => pdf.text(s, x, y, { align: derecha ? "right" : "left" });
  const negrita = (si: boolean) => pdf.setFont("helvetica", si ? "bold" : "normal");
  const linea = () => {
    salto(3);
    pdf.line(IZQ, y, DER, y);
    salto(6);
  };
  const parrafo = (s: string) => {
    for (const renglon of pdf.splitTextToSize(s, DER - IZQ) as string[]) {
      texto(renglon);
      salto(5);
    }
  };

  negrita(true);
  pdf.setFontSize(18);
  texto(tienda.nombreTienda);
  texto(pf.titulo, DER, true);
  negrita(false);
  pdf.setFontSize(10);
  salto(7);
  texto(tienda.emailContacto);
  texto(`${pf.folio}: ${folio}`, DER, true);
  salto(5);
  texto(`${pf.fecha}: ${fechaHora(ahora.toISOString(), locale)}`, DER, true);
  linea();

  parrafo(`${pf.cliente}: ${user ? `${user.nombre} (${user.email})` : pf.sinSesion}`);
  const direccion = [envio.calle, envio.colonia, envio.cp, envio.ciudad, envio.estado].filter((v) => v.trim());
  if (direccion.length) {
    parrafo(`${pf.enviarA}: ${[envio.nombre, ...direccion, envio.telefono].filter((v) => v.trim()).join(", ")}`);
  }
  linea();

  negrita(true);
  texto(pf.cantidad);
  texto(pf.producto, IZQ + 16);
  texto(pf.precio, 160, true);
  texto(pf.importe, DER, true);
  negrita(false);
  salto(7);
  for (const r of renglones) {
    const nombre = pdf.splitTextToSize(r.nombre, 90) as string[];
    texto(String(r.cantidad));
    texto(dinero(r.precio, locale), 160, true);
    texto(dinero(r.precio * r.cantidad, locale), DER, true);
    for (const parte of nombre) {
      texto(parte, IZQ + 16);
      salto(5);
    }
    salto(1);
  }
  linea();

  const total = (etiqueta: string, valor: string) => {
    texto(etiqueta, 160, true);
    texto(valor, DER, true);
    salto(6);
  };
  total(ch.subtotal, dinero(cotizacion.subtotal, locale));
  if (cotizacion.descuento > 0) total(`${ch.cupon} ${cotizacion.cupon}`, `-${dinero(cotizacion.descuento, locale)}`);
  total(ch.envio, cotizacion.costoEnvio > 0 ? dinero(cotizacion.costoEnvio, locale) : ch.gratis);
  negrita(true);
  total(ch.total, dinero(cotizacion.total, locale));
  negrita(false);
  total("", ch.incluyeIva(dinero(cotizacion.iva, locale)));

  salto(6);
  pdf.setFontSize(8);
  parrafo(pf.aviso);

  pdf.save(`prefactura-${folio}.pdf`);
}
