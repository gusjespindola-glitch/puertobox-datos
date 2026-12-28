# PuertoBox — estado al 5/12/2026

Versión corta, con lo vigente. Lo anterior completo (13/11 al 17/11, con el detalle de cada arreglo) está en `docs/historial/ESTADO-hasta-2026-11-17.md`. **No leerlo entero:** buscar ahí con `grep` solo el tema que haga falta.

## ⚠️ URGENTE (desde el 3/12, sigue el 5/12): el bot sin saldo en Anthropic
- La revisión nocturna falla por "credit balance is too low" (informes del 18/11 al 26/11 y del 29/11 al 4/12; el 27 y 28 no hubo charlas). Sin saldo, el cliente solo recibe el mensaje de espera.
- Falta (Gustavo): cargar saldo en platform.claude.com → Facturación, y contestar desde /charlas a los que quedaron esperando.

## URGENTE (23/12): estado del bot y saldo
- Railway: servicio puertobox-datos Online (trial vencido; falta pasar a Hobby para despliegues).
- Anthropic: cargados USD 5 el 23/12. Límite mensual de gasto en USD 20 (se restablece el 1/1/2027). Gasto de nov.: USD 5,17 (el grueso fue Sonnet el 15-16/11, pruebas completas).
- Charlas (Haiku): ver en 2-3 días si el gasto diario queda bajo el tope USD 0,40.
- Pendiente de Gustavo: decidir si la gestión se cobra por envío o por pedido (multi-envío, PR #252).
- **Plan de gasto mínimo (23/12, aprobado por Gustavo; estudio en el chat):** (1) clasificador: hoy Sonnet; pasar a Haiku se hace con la variable `CLASIFICADOR_MODEL=claude-haiku-5-5` en Railway, solo después de revisar 2-3 charlas reales con Gustavo (cuesta). (2) tope diario `GASTO_IA_TOPE_DIA` bajar de 0,40 a 0,20 en Railway. (3) sin difusión masiva hasta que haya ventas que la justifiquen. (4) pauta: pausar una campaña que lleve 7 días sin venta confirmada.

## Gasto (22/11, Gustavo: "se me está gastando todo el saldo y no me gusta")
- **Saldo de Anthropic del bot:** se gastó en unos 2 días. Causas encontradas: (1) el clasificador de posiciones usa Sonnet y desde el 17/11 da hasta 14 vueltas (bibliografía + notas de capítulo obligatorias) reenviando todo sin caché: unos USD 0,30-0,50 por producto, no 0,05; (2) las pruebas del 15 al 17/11 (prueba completa, 10 autopruebas de links, intervenciones v1-v3, simulador) corrieron con la misma plata.
- **Arreglo (PR del 22/11):** `bot/gasto.js` mide lo que gasta cada llamada (tokens reales que devuelve la API, precios de la doc oficial) por día y por parte. Se ve al pie de **/pendientes** y en el resumen de las 9 ("Gasto de IA ayer"). **Tope diario** `GASTO_IA_TOPE_DIA` (USD 0,40 por defecto, se cambia en Railway): pasado el tope, las charlas siguen igual y lo demás (clasificador, archivos, links, revisiones) pasa a Haiku sin búsqueda web; llega un aviso por ntfy. El clasificador ahora marca caché en cada vuelta (lo reenviado se cobra al 5%).
- **Saldo de este chat (Claude):** la tarea "Reunión diaria del equipo" seguía prendida aunque Gustavo la descartó el 16/11 (todos los días, Opus, 8 agentes a la vez). **Pausada el 22/11.** El 22/11 las 3 tareas diarias fallaron por tope de uso. ESTADO.md pasó de 70 KB a esta versión corta para que cada sesión gaste menos al leerlo.
- **Regla:** no correr pruebas con la IA real (prueba completa, simulador, autopruebas, subir `VERSION` de intervenciones o `VERSION_PRUEBA` de links) sin avisarle a Gustavo cuánto cuesta.

## Tareas programadas (consumen el saldo del chat de Claude)
- Activas, todas con Sonnet desde el 22/11 (antes Opus; Gustavo: "dale"): **Criterios de clasificación ARCA** (miércoles 3:17; antes todos los días), **Novedades y precios** (lunes 6:59).
- Pausadas: **Mejora diaria del bot** (5/12, pedido de Gustavo) y **Reunión diaria del equipo** (22/11). Diseño en `docs/equipo/README.md`.
- Criterios ARCA cargados: 240 de 18 normas (16/12). Llegué hasta RG 5511/5522/5542/5574/5576/5597/5618 de 2024 (criterios 51/24 a 160/24, salvo 128/24 por expediente dudoso, 129/24 sin cargar y 146/24 dudoso). Falta: RG 5636/2025 (161/24 a 170/24, anexo ilegible), RG de 2024 anteriores al 51/24 y hacia atrás hasta 2017. Nada nuevo después de la RG 5901/2026 (16/12).

## Bot de WhatsApp (andando)
- Línea del bot **+54 9 221 682-6773**; Gustavo (avisos y WhatsApp Business) 221 698-2199.
- Código `bot/` (prompt `bot/prompt.md`, herramientas `bot/tools.js`). Precios en `data/precios_venta.json → flete_directo`, reglas en `data/negocio.json`, dudas en `data/faq.json` (base única: cambiás ahí y cambia bot, web y páginas).
- Railway: proyecto "sublime-amazement", servicio `puertobox-datos`, volumen `/data`, despliega solo con cada merge a `main`. **El trial vence ~13/12: pasar a Hobby (USD 5/mes) antes o se apaga el bot y la web.**
- Variables: ANTHROPIC_API_KEY, YCLOUD_API_KEY, BUSINESS_NUMBER, OWNER_NUMBER, ADMIN_KEY, DATA_FILE, YCLOUD_WEBHOOK_SECRET, NTFY_TOPIC, GROQ_API_KEY; opcionales PAUSA_HORAS, CLASIFICADOR_MODEL, CLASIFICACIONES_WEB_DIA (15), GASTO_IA_TOPE_DIA (0,40).
- IA: charlas con Haiku 5.5; clasificador, archivos y revisión nocturna con Sonnet 5.5 (pasan a Haiku si se pasa el tope). Anthropic **sin recarga automática**.
- Paneles (abren con cookie después de entrar una vez): puertobox.com.ar/charlas, /pendientes, nomenclador `/nomenclador/` (buscador, buscador con IA, cotizador a mano). Avisos por ntfy (el nombre del tema nunca va al repo).
- Hace: pide los datos juntos (valor, peso, medidas y cajas, unidades) o proforma; lee fotos, PDF, Excel, audios y links de Alibaba (alibaba.fr/.co.uk); clasifica con `clasificar_producto` (web + notas + bibliografía; derecho siempre de ARCA); cotiza con `cotizar` (presupuesto armado por el programa, peso volumétrico explicado); deriva casos difíciles, marcas para reventa, ENACOM, pedidos de más de USD 3.000; empujón único entre 4 y 22 h; presupuesto formal PDF; difusión con plantilla; revisión nocturna 23 h (rama `aprendizaje-bot`) y correcciones desde /charlas.
- Decisiones de precio vigentes: flete por kilo cobrable entero, gestión USD 20 (hasta 5 kg) / USD 40 (más de 5 kg), USD 50 con CUIT de PuertoBox, recargo USD 45 por caja de más de 23 kg (máx. 50 kg), litio +30% del flete (a confirmar con Howard). Costo real: el más barato de UPS/FedEx (UPS hasta 9 kg, FedEx desde 10 kg).

## Publicidad
- Meta (Lena, cuenta act_857973830564446; nunca Cotidiano ni Trevan): corre el reel de WhatsApp directo. Plan: `docs/marketing/meta-plan-2026-11-16.md`. Conjunto "Pruebas" creado y pausado.
- ⚠️ **El reel tiene en la imagen "USD 19/kg desde 20 kg"**; el bot lo respeta a los del anuncio hasta el **23/11** (`negocio.json → anuncio_anterior`). Reemplazar el video o extender la fecha.
- TikTok/Instagram: guiones en `docs/marketing/contenido/`; Gustavo graba la voz, Claude arma los videos.
- Estudios EE.UU. (Miami) del 16-17/11: links en el historial. Falta el costo por kilo desde Miami.

## A validar por Gustavo
- Recargo por batería de litio (número exacto de Howard). Mensaje armado: `docs/howard/consultas-2026-11-15.md`.
- Factura B por el 100% y cargadores de 220 V; scrubs (textiles: ¿derivar?); casco de marca 1 unidad; calzado (cap. 64) con etiquetado en courier.
- Buscador con IA: confirmar en Railway que cita 📖 Vademécum o Manual.
- Antidumping de anteojos de sol (Res. 588/2012) y las 3 propuestas de precio de `docs/precios/2026-11-16.md`.
- Archivar posteos viejos con precios anteriores (Facebook/Instagram).

## Pendientes
00. 28/12 (tarea semanal, PR `novedades-precios-2026-12-28`): bajar el Arancel Integrado nuevo de ARCA (actualizado al 27/12; el repo tiene el del 12/11). Decreto 1497/2026 suprime el INAL (alimentos pasan al SENASA): cambiar "INAL" en `ncm/intervenciones.json` y `bot/prompt.md` cuando salga la reglamentación (a validar por Gustavo). Informe de precios `docs/precios/2026-12-28.md`: Variantes A/B/C para elegir; en 0,5 a 5 kg el peor caso gana menos de USD 10. 3 tests fallan desde antes en main (PDF/foto/Excel del cliente, y otros: revisar).
0. 23/12: PR `ganancia-cotizador` (ganancia en el cotizador, solo Gustavo). Railway en trial vencido: el deploy no sale hasta pasar a Hobby. Decidir si la ganancia resta la pasarela 3%.
1. Railway a Hobby antes del 13/12.
2. Reel con precio viejo antes del 23/11.
3. Mirar en /pendientes el gasto real de IA de los próximos días y ajustar el tope si hace falta.
4. Apagar el AI Agent de YCloud (Inbox > Assignment) si se renueva su crédito.
5. Instagram del bot: frenado en la verificación de Meta (detalle en el historial).
6. Curso: seguir con `docs/curso/README.md` (prioridad: clasificación, Manual 2.ª parte).
7. Limpieza: `ycloud-agent/`, README viejo, `ncm/fuentes_arca/nom.txt` duplicado.
