// Isla de /pedido/[id] (client:load).
import { useEffect, useState } from "react";
import { graphqlClient } from "../../lib/graphql.ts";
import { MUTATION_CANCELAR_PEDIDO, MUTATION_SINCRONIZAR_PAGO } from "../../lib/queries/pagos.ts";
import { mensajeDe } from "../../lib/tipos.ts";
import { t, type Locale } from "../../i18n/index.ts";

interface Props {
  pedidoId: string;
  estado: string;
  puedeCancelar?: boolean;
  locale?: Locale;
}

const RAPIDO = 15;
const MAXIMO = 15 + 56;

export default function SeguimientoPago({ pedidoId, estado, puedeCancelar = false, locale = "es" }: Props) {
  const [trabajando, setTrabajando] = useState<"cancelar" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tr = t(locale).pedido;

  useEffect(() => {
    if (estado !== "pendiente") return;
    let vueltas = 0;
    let temporizador: ReturnType<typeof setTimeout>;
    let activo = true;

    async function revisar() {
      vueltas += 1;
      try {
        const { sincronizarPago } = await graphqlClient(MUTATION_SINCRONIZAR_PAGO, { pedidoId });
        if (sincronizarPago && sincronizarPago.estado !== estado) {
          window.location.reload();
          return;
        }
      } catch {
        /* sin red o backend caído: se intenta en la siguiente vuelta */
      }
      if (activo && vueltas < MAXIMO) {
        temporizador = setTimeout(revisar, vueltas < RAPIDO ? 4000 : 15000);
      }
    }

    temporizador = setTimeout(revisar, 3000);
    return () => {
      activo = false;
      clearTimeout(temporizador);
    };
  }, [pedidoId, estado]);

  async function ejecutar(accion: "cancelar", mutacion: string, variables: Record<string, unknown>) {
    setTrabajando(accion);
    setError(null);
    try {
      await graphqlClient(mutacion, variables);
      window.location.reload();
    } catch (err) {
      setError(mensajeDe(err));
      setTrabajando(null);
    }
  }

  if (estado !== "pendiente") return null;

  return (
    <div className="seguimiento">
      <p className="seguimiento__estado" role="status">
        <span className="seguimiento__punto" aria-hidden="true"></span>
        {tr.esperandoConfirmacion}
      </p>

      {puedeCancelar && (
        <div className="seguimiento__acciones">
          <button
            className="btn btn--link"
            type="button"
            disabled={trabajando !== null}
            onClick={() => {
              if (confirm(tr.confirmarCancelar)) {
                ejecutar("cancelar", MUTATION_CANCELAR_PEDIDO, { id: pedidoId });
              }
            }}
          >
            {trabajando === "cancelar" ? tr.cancelando : tr.cancelarPedido}
          </button>
        </div>
      )}

      {error && <p className="error-box">{error}</p>}
    </div>
  );
}
