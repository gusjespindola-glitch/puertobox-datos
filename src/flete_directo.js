'use strict';
/**
 * Modelo "flete directo" PuertoBox (desde 13/11/2026):
 * - El envío va a nombre y domicilio del cliente por courier (DHL por defecto).
 * - PuertoBox cobra flete + handling fijo, por adelantado, al pesarse en el depósito de China.
 * - Impuestos y gasto administrativo los paga el cliente directo al courier.
 * - El presupuesto es estimado con los datos del proveedor; el flete final es el de la balanza.
 */
const path = require('path');
const precios = require(path.join(__dirname, '..', 'data', 'precios_venta.json'));
const r2 = (n) => Math.round(n * 100) / 100;

const M = precios.flete_directo;

/** Kg cobrable: mayor entre real y volumétrico, redondeado hacia arriba al kilo entero, mínimo 1.
 * 15/11/2026 (Gustavo): nunca medios kilos; la aerolínea redondea al kilo, PuertoBox también. */
function kgCobrable({ kg, largo, ancho, alto, cajas = 1, bultos = null }) {
  // 16/11 (Gustavo: "¿cuando son muchas cajas distintas?"): cada tipo de caja suma su volumétrico.
  const vol = Array.isArray(bultos) && bultos.length
    ? bultos.reduce((t, b) => t + ((b.largo * b.ancho * b.alto) / M.divisor_volumetrico) * (b.cantidad || 1), 0)
    : largo && ancho && alto ? ((largo * ancho * alto) / M.divisor_volumetrico) * (cajas || 1) : 0;
  return Math.max(Math.ceil(Math.max(kg, vol) - 1e-9), 1);
}

function tramo(kg, tabla) {
  return tabla.find((t) => kg >= t.desde_kg && (t.hasta_kg === null || kg < t.hasta_kg));
}

const precioTramo = (t, kg) => (t.total_usd !== undefined ? t.total_usd : r2(t.usd_kg * kg));

/**
 * Flete que cobra PuertoBox para un kg cobrable.
 * Nunca más caro que el arranque de un tramo siguiente: sin esto 9 kg (USD 225) costaba más que 10 kg (USD 200),
 * y lo mismo en 4, 14 y 19 kg. Un cliente que pesa menos no puede pagar más. (Kilos enteros: el tramo arranca en el primer kilo entero.)
 */
function fleteVenta(kg) {
  const t = tramo(kg, M.tramos_venta);
  const siguientes = M.tramos_venta.filter((x) => Math.ceil(x.desde_kg) > kg).map((x) => precioTramo(x, Math.ceil(x.desde_kg)));
  return Math.min(precioTramo(t, kg), ...siguientes);
}

/** Gestión según el tamaño del envío (16/11, Gustavo: USD 20 hasta 5 kg cobrables, USD 40 de ahí en más). */
function gestionPara(kgCob) {
  const t = (M.handling_tramos || []).find((x) => x.hasta_kg == null || kgCob <= x.hasta_kg);
  return t ? t.usd : (M.handling_usd || 0);
}

/** Lo que le paga PuertoBox al forwarder. */
function fleteCosto(kg) {
  // 16/11: Gustavo trabaja con UPS y FedEx (no DHL). Se toma el más barato para ese peso.
  const tablas = (M.couriers_costo || ['tramos_costo_dhl']).map((k) => M[k]).filter(Boolean);
  return Math.min(...tablas.map((tab) => { const t = tramo(kg, tab); return t.total_usd !== undefined ? t.total_usd : r2(t.usd_kg * kg); }));
}
/** Qué courier conviene para ese peso (UPS o FedEx). */
function courierPara(kg) {
  const nombres = { tramos_costo_ups: 'UPS', tramos_costo_fedex: 'FedEx', tramos_costo_dhl: 'DHL' };
  const ks = (M.couriers_costo || ['tramos_costo_dhl']).filter((k) => M[k]);
  const costo = (k) => { const t = tramo(kg, M[k]); return t.total_usd !== undefined ? t.total_usd : t.usd_kg * kg; };
  return nombres[ks.reduce((a, b) => (costo(b) < costo(a) ? b : a))];
}

/**
 * Estimación de impuestos y gasto administrativo que el cliente paga al courier.
 * regimen: 'personal' (franquicia USD 400 FOB si le quedan envíos) o 'comercial'.
 */
function estimarImpuestos({ valorFactura, flete, die, internos = 0, regimen = 'comercial', conFranquicia = true }) {
  const cif = (valorFactura + flete) * 1.01;
  // Pequeños envíos (curso, Courier 2025): derechos y tasa sobre (FOB - 400) + flete + seguro; hasta USD 400 FOB solo IVA.
  let baseDerechos = cif;
  if (regimen === 'personal' && conFranquicia) {
    baseDerechos = valorFactura <= 400 ? 0 : cif - 400;
  }
  const di = baseDerechos * (die / 100);
  const te = baseDerechos * 0.03;
  const intern = (cif + di + te) * (internos / 100);
  const iva = (cif + di + te) * 0.21;
  const pctAdmin = cif < 500 ? 0.20 : 0.095;
  const admin = cif * pctAdmin;
  const adminTotal = admin * (1 + 0.21 + 0.08);
  return {
    cif: r2(cif),
    derechos_y_tasa: r2(di + te),
    iva: r2(iva),
    internos: r2(intern),
    gasto_administrativo: r2(adminTotal),
    total: r2(di + te + iva + intern + adminTotal),
  };
}

/** Presupuesto de UN envío (flete final = peso de balanza). */
function presupuesto1({ kg, largo, ancho, alto, cajas = 1, bultos = null, valorFactura, die = 0, internos = 0, regimen = 'comercial', conFranquicia = true }) {
  const declarado = kgCobrable({ kg, largo, ancho, alto, cajas, bultos });
  const kgPres = Math.ceil(declarado * (1 + (M.tolerancia || 0)) - 1e-9);
  const flete = fleteVenta(kgPres);
  const handling = gestionPara(kgPres);
  // Aduana calcula el CIF con el flete que declara el courier en su factura (~USD 2,50/kg según facturas reales),
  // no con lo que cobra PuertoBox. Sin el dato, se usa el flete de venta (más alto: sobreestima).
  const fleteAduana = M.flete_declarado_usd_kg ? r2(kgPres * M.flete_declarado_usd_kg) : flete;
  const imp = estimarImpuestos({ valorFactura, flete: fleteAduana, die, internos, regimen, conFranquicia });
  return {
    kg_declarado_cobrable: declarado,
    kg_presupuestado: kgPres,
    flete_puertobox_usd: flete,
    handling_puertobox_usd: handling,
    impuestos_estimados_usd: imp,
    total_estimado_usd: r2(flete + handling + imp.total),
    margen_interno_usd: r2(flete + handling - fleteCosto(kgPres)),
  };
}

/**
 * Presupuesto del pedido entero. Si el valor pasa el tope por envío del courier (USD 3.000, negocio.json),
 * se reparte en N envíos parejos: cada uno lleva su gestión y sus impuestos (23/12, Gustavo: multi-envío en el presupuesto).
 */
function presupuesto(args) {
  const tope = require('../data/negocio.json').tope_por_envio_usd;
  const n = args.valorFactura > tope ? Math.ceil(args.valorFactura / tope - 1e-9) : 1;
  if (n <= 1) return presupuesto1(args);
  const f = 1 / n;
  const parte = presupuesto1({
    ...args, valorFactura: args.valorFactura * f, kg: args.kg * f, cajas: (args.cajas || 1) * f,
    bultos: Array.isArray(args.bultos) && args.bultos.length ? args.bultos.map((b) => ({ ...b, cantidad: b.cantidad * f })) : null,
  });
  const todos = Array.from({ length: n }, () => parte);
  const suma = (k) => r2(todos.reduce((s, p) => s + p[k], 0));
  const imp = {};
  for (const k of ['cif', 'derechos_y_tasa', 'iva', 'internos', 'gasto_administrativo', 'total']) imp[k] = r2(todos.reduce((s, p) => s + p.impuestos_estimados_usd[k], 0));
  const kgPres = suma('kg_presupuestado');
  return {
    kg_declarado_cobrable: suma('kg_declarado_cobrable'),
    kg_presupuestado: kgPres,
    flete_puertobox_usd: suma('flete_puertobox_usd'),
    handling_puertobox_usd: suma('handling_puertobox_usd'),
    impuestos_estimados_usd: imp,
    total_estimado_usd: suma('total_estimado_usd'),
    margen_interno_usd: suma('margen_interno_usd'),
    envios: { n, valor_por_envio_usd: r2(args.valorFactura * f), kg_por_envio: r2(kgPres / n) },
  };
}

module.exports = { courierPara, kgCobrable, fleteVenta, fleteCosto, estimarImpuestos, presupuesto, gestionPara };
