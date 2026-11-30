// Isla del asistente de compras con IA ("Vinny"). Se monta en todas las
// páginas de la tienda con client:idle, así que no compite con lo que se ve
// primero.
import { useEffect, useId, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import { enviarMensaje, verConversacion, type MensajeChat, type ProductoSugerido } from "../../lib/agente.ts";
import { dinero } from "../../lib/formato.ts";
import { imagen } from "../../lib/imagen.ts";
import { mensajeDe } from "../../lib/tipos.ts";
import { useCartStore } from "../../stores/cart.ts";
import { rutaEnIdioma, t, type Locale } from "../../i18n/index.ts";
import { traducirTextoCatalogo } from "../../i18n/catalogo.ts";
import "../../styles/asistente.css";

const CLAVE = "vinylink-asistente";

const leerId = (): string | null => {
  try {
    return sessionStorage.getItem(CLAVE);
  } catch {
    return null;
  }
};
const guardarId = (id: string | null) => {
  try {
    if (id) sessionStorage.setItem(CLAVE, id);
    else sessionStorage.removeItem(CLAVE);
  } catch {
    /* sin almacenamiento: la conversación dura lo que la página */
  }
};

// **negritas** y rutas de la tienda (/login, /carrito, /perfil) como enlaces.
function enLinea(texto: string, locale: Locale): ReactNode[] {
  return texto.split(/(\*\*[^*]+\*\*|\/(?:login|carrito|perfil|checkout)\b)/g).map((parte, i) => {
    if (parte.startsWith("**") && parte.endsWith("**")) return <strong key={i}>{parte.slice(2, -2)}</strong>;
    if (/^\/(login|carrito|perfil|checkout)$/.test(parte))
      return (
        <a key={i} href={rutaEnIdioma(locale, parte.slice(1))}>
          {parte}
        </a>
      );
    return parte;
  });
}

function Formato({ texto, locale }: { texto: string; locale: Locale }) {
  const bloques: ReactNode[] = [];
  let lista: string[] = [];
  const cerrarLista = () => {
    if (lista.length)
      bloques.push(
        <ul key={bloques.length}>
          {lista.map((li, i) => (
            <li key={i}>{enLinea(li, locale)}</li>
          ))}
        </ul>
      );
    lista = [];
  };
  for (const linea of texto.split("\n")) {
    const item = linea.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/);
    if (item) {
      lista.push(item[1]);
      continue;
    }
    cerrarLista();
    if (linea.trim()) bloques.push(<p key={bloques.length}>{enLinea(linea.replace(/^#+\s*/, ""), locale)}</p>);
  }
  cerrarLista();
  return <>{bloques}</>;
}

function Tarjetas({ productos, locale }: { productos: ProductoSugerido[]; locale: Locale }) {
  const agregar = useCartStore((s) => s.agregarProducto);
  const [agregados, setAgregados] = useState<Set<string>>(new Set());
  const tr = t(locale).asistente;
  return (
    <ul className="asistente__productos">
      {productos.map((p) => {
        const nombre = traducirTextoCatalogo(p.nombre, locale);
        return (
          <li key={p.id} className="asistente__producto">
            <img src={imagen(p.imagen, 96)} alt="" width={48} height={48} loading="lazy" />
            <span className="asistente__producto-info">
              <strong>{nombre}</strong>
              <span>{dinero(p.precio, locale)}</span>
            </span>
            <button
              type="button"
              className="btn btn--chico"
              disabled={agregados.has(p.id)}
              onClick={() => {
                agregar({ id: p.id, nombre: p.nombre, precio: p.precio, imagen: p.imagen }, 1);
                setAgregados((s) => new Set(s).add(p.id));
              }}
              aria-label={tr.agregarAria(nombre)}
            >
              {agregados.has(p.id) ? tr.agregado : tr.agregar}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

interface Props {
  locale?: Locale;
}

export default function AsistenteChat({ locale = "es" }: Props) {
  const tr = t(locale).asistente;
  const bienvenida: MensajeChat = { rol: "asistente", texto: tr.bienvenida };

  const [abierto, setAbierto] = useState(false);
  const [mensajes, setMensajes] = useState<MensajeChat[]>([bienvenida]);
  const [conversacionId, setConversacionId] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [pensando, setPensando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [historialCargado, setHistorialCargado] = useState(false);
  const id = useId();
  const entrada = useRef<HTMLTextAreaElement>(null);
  const final = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!abierto || historialCargado) return;
    setHistorialCargado(true);
    const guardado = leerId();
    if (!guardado) return;
    verConversacion(guardado)
      .then((r) => {
        setConversacionId(r.conversacionId);
        setMensajes([bienvenida, ...r.mensajes]);
      })
      .catch(() => guardarId(null));
  }, [abierto, historialCargado]);

  useEffect(() => {
    if (!abierto) return;
    entrada.current?.focus();
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAbierto(false);
        boton.current?.focus();
      }
    };
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [abierto]);

  useEffect(() => {
    final.current?.scrollIntoView({ block: "end" });
  }, [mensajes, pensando, abierto]);

  async function mandar(contenido: string) {
    const limpio = contenido.trim();
    if (!limpio || pensando) return;
    setTexto("");
    setError(null);
    setMensajes((m) => [...m, { rol: "cliente", texto: limpio }]);
    setPensando(true);
    try {
      const r = await enviarMensaje(limpio, conversacionId);
      setConversacionId(r.conversacionId);
      guardarId(r.conversacionId);
      setMensajes((m) => [...m, { rol: "asistente", texto: r.respuesta, productos: r.productos }]);
    } catch (err) {
      setError(mensajeDe(err));
      setMensajes((m) => m.slice(0, -1));
      setTexto(limpio);
    } finally {
      setPensando(false);
      entrada.current?.focus();
    }
  }

  function enviar(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    mandar(texto);
  }

  function nueva() {
    guardarId(null);
    setConversacionId(null);
    setMensajes([bienvenida]);
    setError(null);
    entrada.current?.focus();
  }

  return (
    <>
      <button
        ref={boton}
        type="button"
        className="asistente__boton"
        aria-expanded={abierto}
        aria-controls={`${id}-panel`}
        onClick={() => setAbierto((a) => !a)}
      >
        <span aria-hidden="true">{abierto ? "✕" : "💬"}</span>
        <span className="asistente__boton-texto">{abierto ? tr.cerrar : tr.abrir}</span>
      </button>

      {abierto && (
        <section id={`${id}-panel`} className="asistente" role="dialog" aria-labelledby={`${id}-titulo`}>
          <header className="asistente__cabecera">
            <div>
              <h2 id={`${id}-titulo`}>Vinny</h2>
              <p>{tr.subtitulo}</p>
            </div>
            <button type="button" className="btn btn--link" onClick={nueva} disabled={pensando}>
              {tr.nueva}
            </button>
          </header>

          <div className="asistente__mensajes" aria-live="polite" aria-busy={pensando}>
            {mensajes.map((m, i) => (
              <div key={i} className={`asistente__mensaje asistente__mensaje--${m.rol}`}>
                <span className="sr-only">{m.rol === "cliente" ? tr.tu : tr.vinny}</span>
                {m.rol === "asistente" ? <Formato texto={m.texto} locale={locale} /> : <p>{m.texto}</p>}
                {m.productos && m.productos.length > 0 && <Tarjetas productos={m.productos} locale={locale} />}
              </div>
            ))}
            {mensajes.length === 1 && !pensando && (
              <div className="asistente__sugerencias">
                {tr.sugerencias.map((s) => (
                  <button key={s} type="button" className="btn btn--chico" onClick={() => mandar(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {pensando && (
              <p className="asistente__pensando" role="status">
                {tr.pensando}
              </p>
            )}
            <div ref={final} />
          </div>

          {error && (
            <p className="asistente__error" role="alert">
              {error}
            </p>
          )}

          <form className="asistente__form" onSubmit={enviar}>
            <label htmlFor={`${id}-texto`} className="sr-only">
              {tr.labelInput}
            </label>
            <textarea
              id={`${id}-texto`}
              ref={entrada}
              rows={1}
              maxLength={1000}
              value={texto}
              placeholder={tr.placeholder}
              onChange={(e) => setTexto(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  mandar(texto);
                }
              }}
            />
            <button type="submit" className="btn btn--primario" disabled={pensando || !texto.trim()}>
              {tr.enviar}
            </button>
          </form>
          <p className="asistente__aviso">{tr.aviso}</p>
        </section>
      )}
    </>
  );
}
