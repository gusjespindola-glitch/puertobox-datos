'use strict';
// 23/12 Gustavo: el presupuesto formal (PDF) muestra cuando el pedido se reparte en varios envíos.
const test = require('node:test');
const assert = require('node:assert');
const { ejecutar } = require('../tools');
const { crearStore } = require('../store');
const { armarDatos, pdf } = require('../../src/presupuesto_pdf');

test('PDF: pedido de más de USD 3.000 muestra los envíos y la gestión por envío', async () => {
  const input = { kg: 307, cantidad_cajas: 27, valor_factura_usd: 4160, die: 12.6, regimen: 'comercial', unidades: 10, largo_cm: 10, ancho_cm: 10, alto_cm: 10 };
  const r = await ejecutar('cotizar', input, { store: crearStore(null), telefono: 'x', derivaciones: [] });
  assert.strictEqual(r.envios.n, 2);
  const lead = { nombre: 'Prueba', producto: 'test', cotizacion: { input, r } };
  const D = armarDatos({ nro: '0001-00000001', lead, ahora: new Date('2026-12-23T12:00:00Z') });
  assert.match(D.mercaderia.envio, /^2 envíos de USD 2\.080,00 cada uno/);
  assert.ok(D.items.some(([t]) => /Gestión .*\(2 envíos\)/.test(t)));
  const buf = await pdf(D);
  assert.ok(buf && buf.length > 1000);
});

test('PDF: pedido normal sigue igual, sin mención de envíos', async () => {
  const input = { kg: 30, cantidad_cajas: 1, valor_factura_usd: 220, die: 16, regimen: 'comercial', unidades: 10, largo_cm: 10, ancho_cm: 10, alto_cm: 10 };
  const r = await ejecutar('cotizar', input, { store: crearStore(null), telefono: 'x', derivaciones: [] });
  const D = armarDatos({ nro: '0001-00000002', lead: { nombre: 'Prueba', producto: 'test', cotizacion: { input, r } } });
  assert.strictEqual(D.mercaderia.envio, 'Courier comercial');
  assert.ok(!D.items.some(([t]) => /envíos\)/.test(t)));
});
