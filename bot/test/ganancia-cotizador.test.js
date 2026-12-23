'use strict';
// 23/12 Gustavo: quiere ver su ganancia en el cotizador. Solo para él: nunca en el texto del cliente ni para el bot.
const test = require('node:test');
const assert = require('node:assert');
const { cotizarAMano } = require('../server');
const { ejecutar } = require('../tools');
const { crearStore } = require('../store');

const Q = 'kg=92&valor=3000&die=12.6&internos=0&cajas=5&largo=58&ancho=56&alto=54&regimen=comercial';

test('cotizador a mano: muestra la ganancia estimada (3.208 - costo 2.376 = 832)', () => {
  const r = cotizarAMano(new URLSearchParams(Q));
  assert.ok(!r.error, 'no debe dar error: ' + r.error);
  assert.strictEqual(r.total_puertobox_usd, 3208);
  assert.strictEqual(r.ganancia_estimada_usd, 832);
});

test('el bot (sin modo manual) NO recibe la ganancia', async () => {
  const store = crearStore(null);
  const ctx = { store, telefono: '5491100000001', derivaciones: [] };
  const r = await ejecutar('cotizar', {
    kg: 92, cantidad_cajas: 5, largo_cm: 58, ancho_cm: 56, alto_cm: 54,
    valor_factura_usd: 3000, die: 12.6, regimen: 'comercial',
  }, ctx);
  assert.ok(!('ganancia_estimada_usd' in r), 'la ganancia no puede salir al bot');
  assert.ok(!/ganancia|margen/i.test(JSON.stringify(r)), 'ni en texto ni en campos');
});
