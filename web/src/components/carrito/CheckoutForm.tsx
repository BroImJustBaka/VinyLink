// Dueño: Persona B. Checkout con los cinco métodos de Stripe y PayPal.
import { useEffect, useState, type ChangeEvent, type Dispatch, type SubmitEvent, type SetStateAction } from "react";
import {
  loadStripe,
  type Appearance,
  type CssFontSource,
  type Stripe,
  type StripeElementsOptionsMode,
} from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { useCartStore } from "../../stores/cart.ts";
import { graphqlClient } from "../../lib/graphql.ts";
import { ERROR_SIN_SESION } from "../../lib/queries/pedidos.ts";
import {
  MUTATION_CANCELAR_PEDIDO,
  MUTATION_CREAR_PEDIDO,
  MUTATION_SINCRONIZAR_PAGO,
  QUERY_COTIZAR,
} from "../../lib/queries/pagos.ts";
import { QUERY_CODIGO_POSTAL } from "../../lib/queries/integraciones.ts";
import { dinero } from "../../lib/formato.ts";
import {
  mensajeDe,
  type ConfigPagos,
  type Cotizacion,
  type DatosPago,
  type Direccion,
  type DireccionGuardada,
  type MetodoPago,
  type ResultadoPago,
  type UsuarioSesion,
} from "../../lib/tipos.ts";
import { descargarPrefactura, type DatosTienda } from "../../lib/prefactura.ts";
import { rutaEnIdioma, t, type Locale } from "../../i18n/index.ts";
import { traducirTextoCatalogo } from "../../i18n/catalogo.ts";

interface MetodoMeta {
  id: MetodoPago;
  proveedor: "stripe" | "paypal";
}

const METODOS_META: MetodoMeta[] = [
  { id: "credito", proveedor: "stripe" },
  { id: "debito", proveedor: "stripe" },
  { id: "paypal", proveedor: "paypal" },
  { id: "oxxo", proveedor: "stripe" },
  { id: "spei", proveedor: "stripe" },
  { id: "link", proveedor: "stripe" },
];

// Colores y tipografía de la tienda para el formulario de Stripe.
const APARIENCIA: Appearance = {
  theme: "stripe",
  variables: {
    colorPrimary: "#59604a",
    colorText: "#242321",
    colorTextSecondary: "#765640",
    colorBackground: "#fffdf8",
    colorDanger: "#8a4229",
    fontFamily: '"DM Sans", system-ui, sans-serif',
    borderRadius: "6px",
  },
};
const FUENTES: CssFontSource[] = [
  { cssSrc: "https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&display=swap" },
];

const MESES_SIN_INTERESES = {
  paymentMethodOptions: { card: { installments: { enabled: true } } },
} as unknown as Pick<StripeElementsOptionsMode, "paymentMethodOptions">;

// loadStripe descarga Stripe.js una sola vez; se guarda la promesa.
let stripePromise: Promise<Stripe | null> | null = null;
const obtenerStripe = (llave: string) => (stripePromise ??= loadStripe(llave));

const DIRECCION_VACIA: Direccion = {
  nombre: "",
  telefono: "",
  calle: "",
  colonia: "",
  ciudad: "",
  estado: "",
  cp: "",
  referencias: "",
};

const desdeGuardada = (d: DireccionGuardada): Direccion => ({
  nombre: d.nombre,
  telefono: d.telefono,
  calle: d.calle,
  colonia: d.colonia,
  ciudad: d.ciudad,
  estado: d.estado,
  cp: d.cp,
  referencias: d.referencias ?? "",
});

// Lo mismo que revisa el backend (validarDireccion), para avisar antes de pagar.
function errorDeDireccion(d: Direccion, locale: Locale): string | null {
  const ch = t(locale).checkout;
  if (d.nombre.trim().length < 3) return ch.errNombre;
  if (!/^\d{10}$/.test(d.telefono.replace(/\D/g, ""))) return ch.errTelefono;
  if (d.calle.trim().length < 3) return ch.errCalle;
  if (d.colonia.trim().length < 2) return ch.errColonia;
  if (d.ciudad.trim().length < 2) return ch.errCiudad;
  if (d.estado.trim().length < 2) return ch.errEstado;
  if (!/^\d{5}$/.test(d.cp.trim())) return ch.errCp;
  return null;
}

interface Props {
  user?: UsuarioSesion | null;
  pagos?: ConfigPagos | null;
  errorConfig?: string | null;
  direcciones?: DireccionGuardada[];
  tienda?: DatosTienda;
  locale?: Locale;
}

// Lo que reciben los formularios de cada método.
interface PropsForm {
  crearPedido: (pago: DatosPago) => Promise<ResultadoPago>;
  irAlPedido: (pedidoId: string) => void;
  total: number;
  user: UsuarioSesion | null;
  locale: Locale;
}

export default function CheckoutForm({
  user = null,
  pagos = null,
  errorConfig = null,
  direcciones = [],
  tienda = { nombreTienda: "VinyLink", emailContacto: "" },
  locale = "es",
}: Props) {
  const items = useCartStore((s) => s.items);
  const totalLocal = useCartStore((s) => s.total());
  const limpiarLocal = useCartStore((s) => s.limpiarLocal);
  const tr = t(locale);
  const ch = tr.checkout;

  // Métodos disponibles según lo que tenga configurado el backend.
  const disponibles = METODOS_META.filter((m) =>
    m.proveedor === "stripe" ? pagos?.habilitado : pagos?.paypalHabilitado
  );
  const [metodo, setMetodo] = useState<MetodoPago>(disponibles[0]?.id ?? "credito");
  // Dirección: la más reciente de la libreta (o vacía) y si se guarda la nueva.
  const [envio, setEnvio] = useState<Direccion>(() => {
    const d = direcciones[0];
    return d ? desdeGuardada(d) : { ...DIRECCION_VACIA, nombre: user?.nombre ?? "" };
  });
  const [guardarDireccion, setGuardarDireccion] = useState(direcciones.length === 0);
  // Cupón: lo que escribe el cliente y el código que se mandó a cotizar.
  const [textoCupon, setTextoCupon] = useState("");
  const [cupon, setCupon] = useState<string | null>(null);
  const [cotizacion, setCotizacion] = useState<Cotizacion | null>(null);

  // Cada vez que cambia el carrito o el cupón, el backend recalcula el total.
  const claveItems = items.map((it) => `${it.id}x${it.cantidad}`).join(",");
  useEffect(() => {
    if (items.length === 0) return;
    let vigente = true;
    const data = { items: items.map((it) => ({ productoId: it.id, cantidad: it.cantidad })), cupon };
    graphqlClient(QUERY_COTIZAR, { data })
      .then(({ cotizarPedido }: { cotizarPedido: Cotizacion }) => vigente && setCotizacion(cotizarPedido))
      .catch(() => vigente && setCotizacion(null)); // sin cotización se muestra el total local
    return () => {
      vigente = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- claveItems resume `items`
  }, [claveItems, cupon]);

  const total = cotizacion?.total ?? totalLocal;

  if (items.length === 0) {
    return (
      <section>
        <h2>{ch.titulo}</h2>
        <p className="muted">
          {ch.vacio} <a href={rutaEnIdioma(locale, "")}>{ch.seguirComprando}</a>
        </p>
      </section>
    );
  }

  // Llama al backend: crea el pedido, aparta el stock y pide el cobro.
  async function crearPedido(pago: DatosPago): Promise<ResultadoPago> {
    const problema = errorDeDireccion(envio, locale);
    if (problema) {
      document.getElementById("checkout-envio")?.scrollIntoView({ behavior: "smooth" });
      throw new Error(ch.revisarDireccion(problema));
    }
    const data = {
      items: items.map((it) => ({ productoId: it.id, cantidad: it.cantidad })),
      cupon: cotizacion?.cupon ?? null,
      envio: { ...envio, referencias: envio.referencias || null },
      guardarDireccion,
    };
    const { crearPedido: pedidoCreado } = await graphqlClient(MUTATION_CREAR_PEDIDO, { data, pago });
    return pedidoCreado as ResultadoPago;
  }

  // El pedido ya existe: se vacía el carrito local y se va a su página.
  function irAlPedido(pedidoId: string) {
    limpiarLocal();
    window.location.href = rutaEnIdioma(locale, `pedido/${pedidoId}`);
  }

  const props: PropsForm = { crearPedido, irAlPedido, total, user, locale };
  const totalCentavos = Math.round(total * 100);
  const oxxoBloqueado = !!pagos && total > pagos.maximoOxxo;

  return (
    <section className="checkout">
      <a href={rutaEnIdioma(locale, "carrito")}>{ch.volverCarrito}</a>
      <h2>{ch.titulo}</h2>

      <div className="checkout__columnas">
        <div className="checkout__pago">
          <DatosEnvio
            envio={envio}
            setEnvio={setEnvio}
            direcciones={direcciones}
            guardarDireccion={guardarDireccion}
            setGuardarDireccion={setGuardarDireccion}
            locale={locale}
          />
          {!pagos || disponibles.length === 0 ? (
            <div className="error-box">
              <p>{errorConfig ? ch.errorConfig(errorConfig) : ch.sinConfig}</p>
            </div>
          ) : (
            <>
              <fieldset className="metodos">
                <legend>{ch.comoPagar}</legend>
                {disponibles.map((m) => {
                  const bloqueado = m.id === "oxxo" && oxxoBloqueado;
                  const meta = ch.metodos[m.id];
                  return (
                    <label
                      key={m.id}
                      className={`metodo ${metodo === m.id ? "metodo--activo" : ""} ${bloqueado ? "metodo--bloqueado" : ""}`}
                    >
                      <input
                        type="radio"
                        name="metodo"
                        value={m.id}
                        checked={metodo === m.id}
                        disabled={bloqueado}
                        onChange={() => setMetodo(m.id)}
                      />
                      <span className="metodo__texto">
                        <strong>{meta.titulo}</strong>
                        <span className="muted">
                          {bloqueado ? ch.oxxoLimite(dinero(pagos.maximoOxxo, locale)) : meta.detalle}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </fieldset>

              <div className="metodo-panel">
                {(metodo === "credito" || metodo === "debito") && pagos.publishableKey && (
                  <Elements
                    key={`${metodo}-${locale}`}
                    stripe={obtenerStripe(pagos.publishableKey)}
                    options={{
                      mode: "payment",
                      amount: totalCentavos,
                      currency: "mxn",
                      paymentMethodTypes: ["card"],
                      ...(metodo === "credito" ? MESES_SIN_INTERESES : {}),
                      locale: locale === "en" ? "en" : "es-419",
                      appearance: APARIENCIA,
                      fonts: FUENTES,
                    }}
                  >
                    <FormTarjeta metodo={metodo} {...props} />
                  </Elements>
                )}
                {metodo === "paypal" && <FormPaypal {...props} />}
                {metodo === "oxxo" && <FormOxxo {...props} />}
                {metodo === "spei" && (
                  <FormSinDatos metodo="spei" boton={ch.speiBoton} texto={ch.speiTexto} {...props} />
                )}
                {metodo === "link" && (
                  <FormSinDatos metodo="link" boton={ch.linkBoton} texto={ch.linkTexto} {...props} />
                )}
              </div>
            </>
          )}
        </div>

        <aside className="checkout__resumen" aria-label={ch.resumenLabel}>
          <h3>{ch.tuPedido}</h3>
          <ul>
            {items.map((it) => (
              <li key={it.id}>
                <span>
                  {it.cantidad} × {traducirTextoCatalogo(it.nombre, locale)}
                </span>
                <span>{dinero(it.precio * it.cantidad, locale)}</span>
              </li>
            ))}
          </ul>
          {cotizacion && (
            <ul className="checkout__desglose">
              <li>
                <span>{ch.subtotal}</span>
                <span>{dinero(cotizacion.subtotal, locale)}</span>
              </li>
              {cotizacion.descuento > 0 && (
                <li className="checkout__ahorro">
                  <span>
                    {ch.cupon} {cotizacion.cupon}
                  </span>
                  <span>−{dinero(cotizacion.descuento, locale)}</span>
                </li>
              )}
              <li>
                <span>{ch.envio}</span>
                <span>{cotizacion.costoEnvio > 0 ? dinero(cotizacion.costoEnvio, locale) : ch.gratis}</span>
              </li>
            </ul>
          )}
          <p className="checkout__total">
            <span>{ch.total}</span>
            <strong>{dinero(total, locale)}</strong>
          </p>
          {cotizacion && <p className="muted">{ch.incluyeIva(dinero(cotizacion.iva, locale))}</p>}
          {cotizacion && cotizacion.faltaParaEnvioGratis > 0 && (
            <p className="muted">{ch.faltaEnvioGratis(dinero(cotizacion.faltaParaEnvioGratis, locale))}</p>
          )}

          <form
            className="cupon-form"
            onSubmit={(e) => {
              e.preventDefault();
              setCupon(textoCupon.trim() || null);
            }}
          >
            <input
              type="text"
              value={textoCupon}
              onChange={(e) => setTextoCupon(e.target.value)}
              placeholder={ch.cuponPlaceholder}
              aria-label={ch.cuponPlaceholder}
              maxLength={30}
            />
            <button className="btn btn--chico" type="submit">
              {ch.aplicar}
            </button>
          </form>
          {cupon && cotizacion?.errorCupon && <p className="cupon-error">{cotizacion.errorCupon}</p>}
          {cotizacion?.cupon && (
            <p className="cupon-ok">
              ✓ {cotizacion.cuponDescripcion ?? ch.cuponAplicado(cotizacion.cupon)}{" "}
              <button
                className="btn btn--link"
                type="button"
                onClick={() => {
                  setCupon(null);
                  setTextoCupon("");
                }}
              >
                {ch.quitar}
              </button>
            </p>
          )}
          {user && <p className="muted">{ch.comprandoComo(user.nombre, user.email)}</p>}
          <button
            className="btn btn--chico"
            type="button"
            disabled={!cotizacion}
            style={{ marginTop: "0.75rem" }}
            onClick={() =>
              cotizacion &&
              descargarPrefactura({
                tienda,
                user,
                envio,
                cotizacion,
                locale,
                renglones: items.map((it) => ({
                  nombre: traducirTextoCatalogo(it.nombre, locale),
                  cantidad: it.cantidad,
                  precio: it.precio,
                })),
              })
            }
          >
            {ch.prefactura.boton}
          </button>
        </aside>
      </div>
    </section>
  );
}

interface PropsEnvio {
  envio: Direccion;
  setEnvio: Dispatch<SetStateAction<Direccion>>;
  direcciones: DireccionGuardada[];
  guardarDireccion: boolean;
  setGuardarDireccion: (v: boolean) => void;
  locale: Locale;
}

interface ExtraCampo {
  ancho?: boolean;
  type?: string;
  opcional?: boolean;
  autoComplete?: string;
  inputMode?: "text" | "tel" | "numeric";
  maxLength?: number;
  placeholder?: string;
  list?: string;
}

interface CodigoPostal {
  cp: string;
  estado: string;
  municipio: string;
  ciudad: string | null;
  colonias: string[];
}

// Dirección de envío: elegir una de la libreta o escribir una nueva.
function DatosEnvio({ envio, setEnvio, direcciones, guardarDireccion, setGuardarDireccion, locale }: PropsEnvio) {
  const [colonias, setColonias] = useState<string[]>([]);
  const [buscandoCp, setBuscandoCp] = useState(false);
  const ch = t(locale).checkout;

  const cp = envio.cp.trim();
  useEffect(() => {
    if (!/^\d{5}$/.test(cp)) {
      setColonias([]);
      return;
    }
    let vigente = true;
    setBuscandoCp(true);
    graphqlClient(QUERY_CODIGO_POSTAL, { cp })
      .then(({ codigoPostal: c }: { codigoPostal: CodigoPostal | null }) => {
        if (!vigente || !c) return;
        setColonias(c.colonias);
        setEnvio((d) => ({
          ...d,
          estado: c.estado,
          ciudad: c.ciudad || c.municipio,
          colonia: d.colonia || (c.colonias.length === 1 ? c.colonias[0] : ""),
        }));
      })
      .catch(() => {})
      .finally(() => vigente && setBuscandoCp(false));
    return () => {
      vigente = false;
    };
  }, [cp, setEnvio]);

  const cambiar = (campo: keyof Direccion) => (e: ChangeEvent<HTMLInputElement>) =>
    setEnvio((d) => ({ ...d, [campo]: e.target.value }));
  const campo = (nombre: keyof Direccion, etiqueta: string, extra: ExtraCampo = {}) => (
    <label className={extra.ancho ? "campos-direccion__ancho" : undefined}>
      {etiqueta}
      <input
        type={extra.type ?? "text"}
        value={envio[nombre]}
        onChange={cambiar(nombre)}
        required={!extra.opcional}
        autoComplete={extra.autoComplete}
        inputMode={extra.inputMode}
        maxLength={extra.maxLength ?? 120}
        placeholder={extra.placeholder}
        list={extra.list}
      />
    </label>
  );

  return (
    <fieldset className="checkout-seccion" id="checkout-envio">
      <legend>{ch.dondeEnviamos}</legend>
      {direcciones.length > 0 && (
        <label className="direcciones-guardadas">
          {ch.misDirecciones}
          <select
            defaultValue={direcciones[0].id}
            onChange={(e) => {
              const d = direcciones.find((x) => x.id === e.target.value);
              setEnvio(d ? desdeGuardada(d) : { ...DIRECCION_VACIA });
              setGuardarDireccion(!d);
            }}
          >
            {direcciones.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre} · {d.calle}, {d.colonia}, C.P. {d.cp}
              </option>
            ))}
            <option value="">{ch.otraDireccion}</option>
          </select>
        </label>
      )}
      <div className="campos-direccion">
        {campo("nombre", ch.nombreRecibe, { autoComplete: "name" })}
        {campo("telefono", ch.telefono, {
          type: "tel",
          autoComplete: "tel-national",
          inputMode: "tel",
          maxLength: 14,
        })}
        {campo("calle", ch.calle, { ancho: true, autoComplete: "address-line1" })}
        {campo("cp", buscandoCp ? ch.cpBuscando : ch.cp, {
          autoComplete: "postal-code",
          inputMode: "numeric",
          maxLength: 5,
        })}
        {campo("colonia", ch.colonia, { autoComplete: "address-line2", list: "colonias-cp" })}
        <datalist id="colonias-cp">
          {colonias.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        {campo("ciudad", ch.ciudad, { autoComplete: "address-level2" })}
        {campo("estado", ch.estado, { autoComplete: "address-level1" })}
        {campo("referencias", ch.referencias, {
          ancho: true,
          opcional: true,
          placeholder: ch.referenciasPh,
        })}
      </div>
      <label className="guardar-direccion">
        <input type="checkbox" checked={guardarDireccion} onChange={(e) => setGuardarDireccion(e.target.checked)} />
        {ch.guardarDireccion}
      </label>
    </fieldset>
  );
}

// Mensaje de error, con enlace a /login si el problema es la sesión.
function ErrorPago({ error, locale }: { error: string | null; locale: Locale }) {
  if (!error) return null;
  const ch = t(locale).checkout;
  return (
    <div className="error-box" role="alert">
      <p>
        {error.includes(ERROR_SIN_SESION) ? (
          <>
            {ch.necesitasSesion}{" "}
            <a href={`${rutaEnIdioma(locale, "login")}?next=${encodeURIComponent(rutaEnIdioma(locale, "checkout"))}`}>
              {ch.iniciarSesion}
            </a>
          </>
        ) : (
          error
        )}
      </p>
    </div>
  );
}

interface PedidoSincronizado {
  id: string;
  estado: string;
  pago: { estado: string; error: string | null } | null;
}

function FormTarjeta({
  metodo,
  crearPedido,
  irAlPedido,
  total,
  locale,
}: PropsForm & { metodo: "credito" | "debito" }) {
  const stripe = useStripe();
  const elements = useElements();
  const [listo, setListo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ch = t(locale).checkout;

  async function pagar(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!stripe || !elements) return;
    setEnviando(true);
    setError(null);

    try {
      const { error: errorCampos } = await elements.submit();
      if (errorCampos) throw new Error(errorCampos.message);

      const { error: errorToken, confirmationToken } = await stripe.createConfirmationToken({ elements });
      if (errorToken) throw new Error(errorToken.message);

      const r = await crearPedido({ metodo, confirmationTokenId: confirmationToken.id });

      if (r.requiereAccion && r.clientSecret) {
        const { error: error3ds } = await stripe.handleNextAction({ clientSecret: r.clientSecret });
        const { sincronizarPago: pedido }: { sincronizarPago: PedidoSincronizado } = await graphqlClient(
          MUTATION_SINCRONIZAR_PAGO,
          { pedidoId: r.pedido.id }
        );
        if (pedido.estado !== "pagado") {
          if (pedido.estado === "pendiente") {
            await graphqlClient(MUTATION_CANCELAR_PEDIDO, { id: pedido.id }).catch(() => {});
          }
          throw new Error(pedido.pago?.error ?? error3ds?.message ?? ch.error3ds);
        }
      }
      irAlPedido(r.pedido.id);
    } catch (err) {
      setError(mensajeDe(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={pagar} className="checkout-form checkout-form--ancho">
      <PaymentElement
        onReady={() => setListo(true)}
        onLoadError={({ error: e }) => setError(ch.errorStripe(e?.message ?? ""))}
        options={{
          layout: "tabs",
          wallets: { applePay: "never", googlePay: "never", link: "never" },
        }}
      />

      <ErrorPago error={error} locale={locale} />

      <button className="btn btn--primario btn--grande" type="submit" disabled={!stripe || !listo || enviando}>
        {enviando ? ch.procesandoPago : ch.pagar(dinero(total, locale))}
      </button>
    </form>
  );
}

function FormPaypal({ crearPedido, total, locale }: PropsForm) {
  const limpiarLocal = useCartStore((s) => s.limpiarLocal);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ch = t(locale).checkout;

  async function continuar() {
    setEnviando(true);
    setError(null);
    try {
      const r = await crearPedido({ metodo: "paypal" });
      if (!r.urlAprobacion) throw new Error(ch.paypalSinUrl);
      limpiarLocal();
      window.location.href = r.urlAprobacion;
    } catch (err) {
      setError(mensajeDe(err));
      setEnviando(false);
    }
  }

  return (
    <div className="checkout-form checkout-form--ancho">
      <p className="metodo-panel__texto">{ch.paypalTexto(dinero(total, locale))}</p>
      <ErrorPago error={error} locale={locale} />
      <button className="btn btn--grande btn--paypal" type="button" onClick={continuar} disabled={enviando}>
        {enviando ? ch.paypalConectando : ch.paypalContinuar}
      </button>
    </div>
  );
}

function FormOxxo({ crearPedido, irAlPedido, user, locale }: PropsForm) {
  const [nombre, setNombre] = useState(user?.nombre ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ch = t(locale).checkout;

  async function generar(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setEnviando(true);
    setError(null);
    try {
      const r = await crearPedido({ metodo: "oxxo", nombre, email });
      irAlPedido(r.pedido.id);
    } catch (err) {
      setError(mensajeDe(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={generar} className="checkout-form">
      <label>
        {ch.oxxoNombre}
        <input
          type="text"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          required
          autoComplete="name"
          placeholder={ch.oxxoNombrePh}
        />
      </label>
      <label>
        {ch.oxxoEmail}
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
      </label>

      <ErrorPago error={error} locale={locale} />

      <button className="btn btn--primario btn--grande" type="submit" disabled={enviando}>
        {enviando ? ch.oxxoGenerando : ch.oxxoGenerar}
      </button>
    </form>
  );
}

interface PropsSinDatos extends PropsForm {
  metodo: "spei" | "link";
  boton: string;
  texto: string;
}

function FormSinDatos({ metodo, boton, texto, crearPedido, irAlPedido, locale }: PropsSinDatos) {
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ch = t(locale).checkout;

  async function generar() {
    setEnviando(true);
    setError(null);
    try {
      const r = await crearPedido({ metodo });
      irAlPedido(r.pedido.id);
    } catch (err) {
      setError(mensajeDe(err));
      setEnviando(false);
    }
  }

  return (
    <div className="checkout-form checkout-form--ancho">
      <p className="metodo-panel__texto">{texto}</p>
      <ErrorPago error={error} locale={locale} />
      <button className="btn btn--primario btn--grande" type="button" onClick={generar} disabled={enviando}>
        {enviando ? ch.generando : boton}
      </button>
    </div>
  );
}
