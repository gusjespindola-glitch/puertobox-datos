'use strict';
// Arreglos de la auditoría del 14/11/2026 (docs/auditoria/2026-11-14-completa.md).
const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const { fleteVenta, fleteCosto } = require('../src/flete_directo');
const { ejecutar } = require('../bot/tools');
const { firmaYCloudOk, servidor } = require('../bot/server');
const { crearStore } = require('../bot/store');
const paginas = require('../src/paginas');
const negocio = require('../src/negocio');

test('flete: pesar más nunca cuesta menos (sin saltos de tramo)', () => {
  let prev = 0;
  for (let kg = 1; kg <= 60; kg += 0.5) {
    const v = fleteVenta(kg);
    assert.ok(v >= prev, `${kg} kg (USD ${v}) sale más barato que ${kg - 0.5} kg (USD ${prev})`);
    prev = v;
  }
  assert.strictEqual(fleteVenta(9.5), fleteVenta(10));
});

test('flete: nunca se pierde, ni con la caja 15% más pesada', () => {
  for (let kg = 1; kg <= 60; kg += 0.5) {
    const peor = Math.ceil(kg * 1.15 * 2) / 2;
    assert.ok(fleteVenta(kg) + 20 - fleteCosto(peor) > 0, `${kg} kg pierde plata`);
  }
});

test('cotizar: frena datos imposibles y pedidos sobre el tope', () => {
  const ctx = { store: crearStore(null), telefono: '1', derivaciones: [] };
  assert.ok(ejecutar('cotizar', { kg: 0, valor_factura_usd: 100, die: 20, regimen: 'comercial', unidades: 10 }, ctx).error);
  assert.ok(ejecutar('cotizar', { kg: 5, valor_factura_usd: 0, die: 20, regimen: 'comercial', unidades: 10 }, ctx).error);
  const grande = ejecutar('cotizar', { kg: 50, valor_factura_usd: 8000, die: 20, regimen: 'comercial', unidades: 10 , cantidad_cajas: 1, largo_cm: 10, ancho_cm: 10, alto_cm: 10 }, ctx);
  assert.ok(grande.envios && grande.envios.n === 3 && grande.flete_puertobox_usd > 0, "23/12: el pedido se reparte en envíos y se cotiza");
});

test('cotizar: el flete es firme solo con medidas y cajas de hasta 50 kg (máximo por bulto, Gustavo 15/11)', () => {
  const ctx = { store: crearStore(null), telefono: '1', derivaciones: [] };
  const base = { valor_factura_usd: 300, die: 20, regimen: 'comercial', unidades: 10 };
  assert.strictEqual(ejecutar('cotizar', { ...base, kg: 5, largo_cm: 40, ancho_cm: 30, alto_cm: 30 , cantidad_cajas: 1 }, ctx).flete_firme, true);
  // Sin medidas o sin cantidad de cajas no hay presupuesto (Gustavo 15/11 17:59: "no podemos pasar presupuestos sin todos los parámetros").
  const sinMedidas = ejecutar('cotizar', { ...base, kg: 5, cantidad_cajas: 1 }, ctx);
  assert.match(sinMedidas.error, /medidas/);
  assert.strictEqual(sinMedidas.flete_puertobox_usd, undefined);
  const sinCajas = ejecutar('cotizar', { ...base, kg: 5, largo_cm: 40, ancho_cm: 30, alto_cm: 30 }, ctx);
  assert.match(sinCajas.error, /cajas/);
  assert.strictEqual(sinCajas.total_puertobox_usd, undefined);
  // 30 kg en una caja ahora se cotiza normal (antes el tope era 23 kg).
  assert.strictEqual(ejecutar('cotizar', { ...base, kg: 30, largo_cm: 50, ancho_cm: 40, alto_cm: 50 , cantidad_cajas: 1 }, ctx).flete_firme, true);
  const pesada = ejecutar('cotizar', { ...base, kg: 60, largo_cm: 60, ancho_cm: 50, alto_cm: 50 , cantidad_cajas: 1 }, ctx);
  assert.strictEqual(pesada.flete_firme, false);
  assert.match(pesada.aviso, /máximo por bulto/);
});

test('cotizar: uso propio sin envíos con beneficio paga derechos', () => {
  const ctx = { store: crearStore(null), telefono: '1', derivaciones: [] };
  const base = { kg: 2, valor_factura_usd: 80, die: 20, regimen: 'personal', unidades: 10, cantidad_cajas: 1, largo_cm: 20, ancho_cm: 20, alto_cm: 10 };
  const con = ejecutar('cotizar', base, ctx).detalle_impuestos.derechos_y_tasa;
  const sin = ejecutar('cotizar', { ...base, sin_franquicia: true , cantidad_cajas: 1, largo_cm: 10, ancho_cm: 10, alto_cm: 10 }, ctx).detalle_impuestos.derechos_y_tasa;
  assert.strictEqual(con, 0);
  assert.ok(sin > 0);
});

test('webhook: firma de YCloud', () => {
  const secreto = 'whsec_prueba';
  const cuerpo = '{"type":"x"}';
  const t = Math.floor(Date.now() / 1000);
  const s = crypto.createHmac('sha256', secreto).update(`${t}.${cuerpo}`).digest('hex');
  assert.ok(firmaYCloudOk(`t=${t},s=${s}`, cuerpo, secreto));
  assert.ok(!firmaYCloudOk(`t=${t},s=${s}`, cuerpo + ' ', secreto), 'cuerpo cambiado');
  assert.ok(!firmaYCloudOk(undefined, cuerpo, secreto), 'sin firma');
  assert.ok(!firmaYCloudOk(`t=${t - 3600},s=${crypto.createHmac('sha256', secreto).update(`${t - 3600}.${cuerpo}`).digest('hex')}`, cuerpo, secreto), 'firma vieja');
  assert.ok(firmaYCloudOk(undefined, cuerpo, undefined), 'sin secreto configurado acepta (como antes)');
});

test('webhook: un cuerpo que no es JSON no tira el servidor', async () => {
  const srv = servidor().listen(0);
  await new Promise((r) => srv.once('listening', r));
  const url = `http://127.0.0.1:${srv.address().port}`;
  const r = await fetch(`${url}/webhook`, { method: 'POST', body: 'esto no es json' });
  assert.strictEqual(r.status, 200);
  const sigue = await fetch(`${url}/salud`);
  assert.strictEqual(sigue.status, 200);
  srv.close();
});

test('web: WhatsApp con link real y vista previa para compartir', () => {
  const h = paginas.home();
  const d = negocio.datos();
  assert.ok(!/href="#" data-wa/.test(h), 'quedó un botón de WhatsApp con href="#"');
  assert.ok(h.includes(`href="${d.wa_link}"`));
  assert.ok(h.includes('og:title') && h.includes('rel="canonical"'));
  assert.ok(!/id="cnt1">0</.test(h), 'el número de la portada arranca en 0');
  assert.ok(h.includes(`id="cnt1">${d.usd_kg_total_desde}<`), 'la portada muestra el kilo con la gestión incluida, igual que el bot');
});

test('textos: el depósito de China no es "nuestro" y en Argentina no hay depósito', () => {
  const fs = require('fs');
  for (const f of ['bot/prompt.md', 'web/sitio/index.html']) {
    const t = fs.readFileSync(require('path').join(__dirname, '..', f), 'utf8');
    assert.ok(!/nuestro depósito|depósito de PuertoBox|sin depósito físico/i.test(t), f);
  }
});

test('envío dentro de China: lo paga el cliente y lo dicen el bot, la web y la herramienta', () => {
  const fs = require('fs'); const path = require('path');
  const prompt = negocio.render(fs.readFileSync(path.join(__dirname, '..', 'bot', 'prompt.md'), 'utf8'));
  assert.match(prompt, /fábrica al depósito en Shenzhen lo paga el cliente/);
  assert.match(prompt, /include the delivery to my forwarder's warehouse in Shenzhen/);
  assert.match(paginas.home(), /Ese envío dentro de China lo pagás vos/);
  assert.match(paginas.home(), /Quién paga el envío de la fábrica/);
  const ctx = { store: crearStore(null), telefono: '1', derivaciones: [] };
  assert.match(ejecutar('cotizar', { kg: 5, valor_factura_usd: 300, die: 20, regimen: 'comercial', unidades: 10 , cantidad_cajas: 1, largo_cm: 10, ancho_cm: 10, alto_cm: 10 }, ctx).reglas, /Shenzhen NO está incluido/);
});

test('presupuesto: lo de PuertoBox separado de los impuestos del courier (sin total mezclado)', () => {
  const fs = require('fs'); const path = require('path');
  const ctx = { store: crearStore(null), telefono: '1', derivaciones: [] };
  const r = ejecutar('cotizar', { kg: 5, valor_factura_usd: 300, die: 20, regimen: 'comercial', unidades: 10, largo_cm: 40, ancho_cm: 30, alto_cm: 30 , cantidad_cajas: 1 }, ctx);
  assert.strictEqual(r.total_puertobox_usd, r.flete_puertobox_usd + r.handling_puertobox_usd);
  assert.strictEqual(r.total_estimado_usd, undefined);
  const prompt = negocio.render(fs.readFileSync(path.join(__dirname, '..', 'bot', 'prompt.md'), 'utf8'));
  // 16/11: el presupuesto lo arma cotizar (texto_presupuesto): total de PuertoBox e impuestos aparte, sin repetir PuertoBox
  assert.match(r.texto_presupuesto, /\*Total: USD [\d.,]+\*/);
  assert.match(r.texto_presupuesto, /Impuestos estimados, aparte/);
  assert.ok(!/PuertoBox/.test(r.texto_presupuesto));
  assert.ok(!/Total estimado: USD/.test(prompt));
});

test('impuestos: el estimado reproduce la factura real de UPS (flete declarado, no el de venta)', () => {
  const { presupuesto } = require('../src/flete_directo');
  const f = require('../data/facturas_reales.json').facturas.find((x) => x.id === 'ups-2026-01');
  const real = f.usd.derechos + f.usd.tasa_estadistica + f.usd.iva_importacion + f.usd.gasto_documental + f.usd.iva_gasto_documental;
  const bot = presupuesto({ kg: f.kg, valorFactura: f.usd.fob, die: 16.1, regimen: 'comercial' }).impuestos_estimados_usd.total;
  assert.ok(bot >= real, `el estimado (${bot}) no puede quedar por debajo de lo real (${real})`);
  assert.ok(bot <= real * 1.05, `el estimado (${bot}) se pasa más de 5% de lo real (${real})`);
});

test('cotizar deja el lead como cotizado (para el seguimiento)', () => {
  const st = crearStore(null);
  const ctx = { store: st, telefono: '5491100000007', derivaciones: [] };
  ejecutar('cotizar', { kg: 5, valor_factura_usd: 300, die: 20, regimen: 'comercial', unidades: 10 , cantidad_cajas: 1, largo_cm: 10, ancho_cm: 10, alto_cm: 10 }, ctx);
  assert.strictEqual(st.lead('5491100000007').estado, 'cotizado');
  st.guardarLead('5491100000007', { estado: 'listo_para_cerrar' });
  ejecutar('cotizar', { kg: 6, valor_factura_usd: 300, die: 20, regimen: 'comercial', unidades: 10 , cantidad_cajas: 1, largo_cm: 10, ancho_cm: 10, alto_cm: 10 }, ctx);
  assert.strictEqual(st.lead('5491100000007').estado, 'listo_para_cerrar', 'no lo baja de estado');
});

test('tope diario: un chat que manda mensajes sin parar se pausa y avisa una vez', async () => {
  process.env.TOPE_MENSAJES_DIA = '3';
  delete require.cache[require.resolve('../bot/server')];
  const { procesar } = require('../bot/server');
  const st = crearStore(null);
  for (let i = 0; i < 3; i++) st.contarRespuesta('5491100000008');
  const salidas = await procesar({ type: 'whatsapp.inbound_message.received', whatsappInboundMessage: { id: 'spam4', from: '+5491100000008', type: 'text', text: { body: 'hola' } } }, { store: st, debounceMs: 0, fetchImpl: async () => ({ ok: true, json: async () => ({}), text: async () => '' }) });
  assert.ok(st.estaPausado('5491100000008'));
  assert.match(salidas[0].body, /más de 3 mensajes/);
  delete process.env.TOPE_MENSAJES_DIA;
});

test('instagram: sin IG_APP_SECRET no procesa nada (no se puede gastar el saldo con mensajes falsos)', async () => {
  delete process.env.IG_APP_SECRET;
  const { servidor } = require('../bot/server');
  const s = servidor().listen(0); await new Promise((r) => s.once('listening', r));
  const r = await fetch(`http://127.0.0.1:${s.address().port}/instagram`, { method: 'POST', body: '{"object":"instagram","entry":[]}' });
  assert.strictEqual(r.status, 503);
  s.close();
});

test('Gustavo: "borrar" se entiende escrito como venga (con o sin #, espacio, punto, mayúscula, acento)', () => {
  const { intencionGustavo } = require('../bot/server');
  for (const t of ['#borrar', '# borrar', 'Borrar', 'borrar.', 'Borrá todo', 'reiniciar', 'Empezar de nuevo!', '#Borrar ', 'borrar la conversación']) assert.strictEqual(intencionGustavo(t), '#borrar', t);
  for (const t of ['pendientes', '¿Quién me falta atender?']) assert.strictEqual(intencionGustavo(t), '#pendientes', t);
  for (const t of ['quiero traer remeras', 'hola', '#borrar 5491111111111', 'no borres nada']) assert.strictEqual(intencionGustavo(t), null, t);
});

test('Gustavo: "borrar" por audio también borra la conversación', async () => {
  process.env.OWNER_NUMBER = '5492216982199'; process.env.GROQ_API_KEY = 'gsk_x';
  delete require.cache[require.resolve('../bot/server')];
  const { procesar } = require('../bot/server');
  const st = crearStore(null); st.agregar('5492216982199', 'user', 'hola');
  const fetchImpl = async (u) => String(u).includes('groq') ? { ok: true, json: async () => ({ text: 'Borrar.' }) } : { ok: true, arrayBuffer: async () => new ArrayBuffer(100), json: async () => ({}), text: async () => '' };
  const s = await procesar({ type: 'whatsapp.inbound_message.received', whatsappInboundMessage: { id: 'aud1', from: '+5492216982199', type: 'audio', audio: { link: 'https://api.ycloud.com/x' } } }, { store: st, fetchImpl, debounceMs: 0 });
  assert.match(s[0].body, /borré tu conversación/);
  assert.strictEqual(st.historial('5492216982199').length, 0);
  delete process.env.GROQ_API_KEY;
});

test('al cliente: "nuestro despachante" (no el nombre) y los impuestos se pagan a "la empresa de transporte"', () => {
  const fs = require('fs'); const path = require('path');
  const prompt = negocio.render(fs.readFileSync(path.join(__dirname, '..', 'bot', 'prompt.md'), 'utf8'));
  assert.ok(!/(lo confirma|le escribe|lo asesora|revisa que)[^.\n]{0,15}Gustavo|Gustavo (lo confirma|confirma el plazo|le escribe|lo asesora|revisa)/.test(prompt.replace(/derivá a Gustavo/g, '')), 'el prompt le hace decir "Gustavo" al cliente');
  const rr = ejecutar('cotizar', { kg: 5, valor_factura_usd: 300, die: 20, regimen: 'comercial', unidades: 10, cantidad_cajas: 1, largo_cm: 40, ancho_cm: 30, alto_cm: 30 }, { store: crearStore(null), telefono: 'x', derivaciones: [] });
  assert.match(rr.texto_presupuesto, /se pagan a la empresa de transporte\)/);
  assert.ok(!/pagás al courier|Se los pagás al courier/.test(prompt));
  const faq = JSON.stringify(require('../data/faq.json'));
  assert.ok(!/Gustavo/.test(faq.replace(/"_meta"[^]*?",/, '')), 'faq.json nombra a Gustavo');
  const web = paginas.home();
  assert.ok(!/al courier/.test(web), 'la web dice "al courier"');
});

test('respuestas claras: sin "?." y el prompt prohíbe frases vacías como "se pueden evaluar"', () => {
  const { limpiar } = require('../bot/agent');
  assert.strictEqual(limpiar('¿Las fundas tienen alguna marca o logo?.'), '¿Las fundas tienen alguna marca o logo?');
  assert.strictEqual(limpiar('Ya está!. Te escribo.'), 'Ya está! Te escribo.');
  const prompt = require('fs').readFileSync(require('path').join(__dirname, '..', 'bot', 'prompt.md'), 'utf8');
  assert.match(prompt, /Sí, las fundas las traemos/);
  assert.match(prompt, /"se puede\(n\) evaluar"/);
});

test('cotizar con unidades: costo por unidad puesta en la casa = (producto + PuertoBox + impuestos) / unidades', () => {
  const ctx = { store: crearStore(null), telefono: '1', derivaciones: [] };
  const r = ejecutar('cotizar', { kg: 5, valor_factura_usd: 300, die: 35, regimen: 'comercial', largo_cm: 40, ancho_cm: 30, alto_cm: 20, unidades: 100 , cantidad_cajas: 1 }, ctx);
  const esperado = Math.round(((300 + r.total_puertobox_usd + r.impuestos_y_gastos_estimados_usd) / 100) * 100) / 100;
  assert.strictEqual(r.costo_por_unidad_usd, esperado);
  assert.strictEqual(r.producto_por_unidad_usd, 3);
  // 16/11: sin unidades el bot no cotiza (todos los parámetros); el cotizador a mano de Gustavo sí, sin costo por unidad.
  const sin = ejecutar('cotizar', { kg: 5, valor_factura_usd: 300, die: 35, regimen: 'comercial', cantidad_cajas: 1, largo_cm: 10, ancho_cm: 10, alto_cm: 10 }, ctx);
  assert.match(sin.error, /unidades/);
  assert.strictEqual(sin.flete_puertobox_usd, undefined);
  const manual = ejecutar('cotizar', { kg: 5, valor_factura_usd: 300, die: 35, regimen: 'comercial', cantidad_cajas: 1, largo_cm: 10, ancho_cm: 10, alto_cm: 10 }, { ...ctx, manual: true });
  assert.strictEqual(manual.costo_por_unidad_usd, undefined);
  assert.ok(manual.flete_puertobox_usd > 0);
});

test('media pública: sirve los videos de web/media y nada fuera de ahí', () => {
  const r = paginas.servir('/media/reel01-remeras.mp4', new URLSearchParams());
  assert.strictEqual(r.tipo, 'video/mp4');
  assert.ok(r.cuerpo.length > 1000);
  assert.strictEqual(paginas.servir('/media/..%2F..%2Fpackage.json', new URLSearchParams()), null);
  assert.strictEqual(paginas.servir('/media/no-existe.mp4', new URLSearchParams()), null);
});

test('/wa: link de bio que sale del navegador de TikTok y lleva al bot', () => {
  const r = paginas.servir('/wa', new URLSearchParams());
  assert.ok(r && /wa\.me\/5492216826773/.test(r.cuerpo) && /Abrir en el navegador/.test(r.cuerpo));
  assert.ok(/noindex/.test(r.cuerpo));
  assert.strictEqual(paginas.servir('/tiktok', new URLSearchParams()).cuerpo, r.cuerpo);
});

test('apenas sabe el producto, pide valor, peso y medidas juntos (o la proforma) y después lo que falte de a uno (Gustavo 16/11)', () => {
  const prompt = require('fs').readFileSync(require('path').join(__dirname, '..', 'bot', 'prompt.md'), 'utf8');
  assert.match(prompt, /pedile todos los datos juntos, en un solo mensaje/);
  assert.match(prompt, /proforma o el packing list/);
  assert.match(prompt, /Después, de a uno/);
});
