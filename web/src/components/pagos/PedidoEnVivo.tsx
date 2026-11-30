// Isla (client:only) que sigue un pedido con la subscription `pedidoActualizado(id)`.
import { useEffect, useRef, useState } from "react";
import { suscribirse } from "../../lib/tiempoReal.ts";
import { nombreEstadoPedido } from "../../lib/formato.ts";
import { t, type Locale } from "../../i18n/index.ts";

const SUBSCRIPTION = `
  subscription PedidoActualizado($id: ID) {
    pedidoActualizado(id: $id) { id estado numeroGuia montoReembolsado historial { fecha } }
  }
`;

interface Cambio {
  estado: string;
  numeroGuia: string | null;
  montoReembolsado: number;
  historial?: { length: number };
}

interface Props {
  pedidoId: string;
  estado: string;
  numeroGuia?: string | null;
  montoReembolsado?: number;
  eventos?: number;
  recargarSolo?: boolean;
  locale?: Locale;
}

const huella = (p: Cambio) => JSON.stringify([p.estado, p.numeroGuia, p.montoReembolsado, p.historial?.length]);

export default function PedidoEnVivo({
  pedidoId,
  estado,
  numeroGuia = null,
  montoReembolsado = 0,
  eventos = 0,
  recargarSolo = false,
  locale = "es",
}: Props) {
  const inicial = useRef(huella({ estado, numeroGuia, montoReembolsado, historial: { length: eventos } }));
  const [cambio, setCambio] = useState<Cambio | null>(null);
  const tr = t(locale).pedido;

  useEffect(
    () =>
      suscribirse<{ pedidoActualizado: Cambio }>(SUBSCRIPTION, { id: String(pedidoId) }, ({ pedidoActualizado: p }) => {
        if (huella(p) === inicial.current) return;
        if (recargarSolo) window.location.reload();
        else setCambio(p);
      }),
    [pedidoId, recargarSolo]
  );

  if (!cambio) return null;
  return (
    <div className="aviso-vivo" role="status">
      <span>
        {tr.cambioVivo}
        {cambio.estado !== estado ? ` (${tr.ahora}: ${nombreEstadoPedido(cambio.estado, locale)})` : ""}.
      </span>
      <button className="btn btn--chico btn--primario" onClick={() => window.location.reload()}>
        {tr.verCambios}
      </button>
    </div>
  );
}
