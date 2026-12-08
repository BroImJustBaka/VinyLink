// Pagos con Stripe y PayPal: configuración pública, crear el pedido (cobrar) y
// seguimiento del cobro. Lo usan /checkout y /pedido/[id].

// Todos los datos del cobro que se muestran en /pedido/[id] y en el panel.
export const CAMPOS_PAGO = `
  id
  metodo
  estado
  monto
  error
  meses
  tarjeta { marca ultimos4 fondos }
  oxxo { referencia urlFicha expiraEn }
  spei { clabe banco referencia montoRestante urlInstrucciones }
  link { url expiraEn }
  paypal { url ordenId correoPagador }
`;

export const QUERY_CONFIG_PAGOS = `
  query ConfigPagos {
    configPagos {
      habilitado
      publishableKey
      modoPrueba
      minimo
      maximoOxxo
      paypalHabilitado
    }
  }
`;

export const MUTATION_CREAR_PEDIDO = `
  mutation CrearPedido($data: PedidoInput!, $pago: DatosPagoInput!) {
    crearPedido(data: $data, pago: $pago) {
      requiereAccion
      clientSecret
      urlAprobacion
      pedido {
        id
        estado
        total
      }
    }
  }
`;

export const MUTATION_SINCRONIZAR_PAGO = `
  mutation SincronizarPago($pedidoId: ID!) {
    sincronizarPago(pedidoId: $pedidoId) {
      id
      estado
      pago { estado error }
    }
  }
`;

export const MUTATION_CANCELAR_PEDIDO = `
  mutation CancelarPedido($id: ID!) {
    cancelarPedido(id: $id) {
      id
      estado
    }
  }
`;

// Desglose del carrito calculado por el backend (subtotal, cupón, envío, IVA).
export const QUERY_COTIZAR = `
  query CotizarPedido($data: PedidoInput!) {
    cotizarPedido(data: $data) {
      subtotal
      descuento
      costoEnvio
      total
      iva
      cupon
      cuponDescripcion
      errorCupon
      faltaParaEnvioGratis
    }
  }
`;

// Datos de la tienda para el encabezado de la prefactura.
export const QUERY_DATOS_TIENDA = `
  query DatosTienda {
    configuracionTienda { nombreTienda emailContacto }
  }
`;

export const QUERY_MIS_DIRECCIONES = `
  query MisDirecciones {
    misDirecciones { id nombre telefono calle colonia ciudad estado cp referencias }
  }
`;
