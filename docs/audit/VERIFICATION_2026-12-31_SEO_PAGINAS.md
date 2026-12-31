# Verificación, 31 de diciembre de 2026: comparativas y guías

Revisión interna. **No es una auditoría externa.** Rama `claude/seo-f07-paginas`.

## Lo comprobado

- `node scripts/seo/crawl.mjs` sobre la app construida: 276 páginas (26 nuevas), sin fallos. Ahora mira también que las migas de cada página lleven a páginas nuestras y acaben en ella, y que respondan `/feed.xml`, `/llms.txt` y la tabla en CSV y JSON.
- En Chrome, siete de las páginas nuevas, en ordenador (1280 px) y en móvil (390 px), en los dos idiomas: sin errores de consola, sin una petición a otro sitio y sin desbordarse a lo ancho.
- Peso de lo primero que pide cada página: 145 KB comprimidos en las nuevas. La documentación baja de 251 a 157 KB: su menú traía el texto de todas las páginas. `bundle-budget.mjs --check`: las trece páginas con límite, dentro; el de la documentación baja con ella.
- La documentación, en Chrome: el menú lateral, el cajón del móvil y el buscador (en español, «contraseña», 13 resultados) funcionan y no pierden el idioma.
- `npx vitest run test/unit/seo`: entre otras cosas, que cada texto está en los dos idiomas con los mismos enlaces y las mismas cifras; que ninguno usa las palabras prohibidas del registro de afirmaciones; que cada página dice cuándo conviene otra app, y cada comparativa, lo que le falta a Ledger Chat; que dos páginas no comparten más de un 15 % de sus frases; y que los 32 GB son los del código.

## De dónde salen los datos de las otras apps

De sus propias páginas de ayuda, con la dirección y el día en cada casilla (`lib/seo/compare.ts`). Tres excepciones, dichas en la propia página o visibles en su enlace:

| Dato | Fuente |
|---|---|
| Alta de Signal sin número: Android, unos 3 dólares, y en iPhone solo usar una cuenta ya hecha | AboutSignal, que no es de Signal. La ayuda de Signal todavía habla de la beta de Android |
| Tope de archivos de Signal: 100 MB | El código de Signal Desktop. El servidor de Signal puede cambiarlo sin publicar una versión |
| Discord clasifica las cuentas por edad en todo el mundo desde septiembre | Outlook Respawn; que la mayoría no pasará por una comprobación lo dice Discord |

Las copias que se pudieron leer de WhatsApp (nombres de usuario) y de Telegram eran del 26 y el 27 de octubre: por eso esas páginas dicen «entre el 26 de octubre y el 31 de diciembre».

## Lo que se encontró por el camino

- La entrada «What encryption covers in Ledger Chat today» decía que un mensaje puede ir por nuestro servidor cuando la red falla. Esa vía responde 410 desde el 29 de octubre. Quitado, en los cinco idiomas. Faltaban, en cambio, las comunidades públicas y los estados. Añadidos.
- En `/es`, los enlaces de la portada a «Todo lo que hace» y a las preguntas llevaban a la página sin idioma. Corregido.
- El borrador decía que Signal exige un teléfono. Ya no es así: la comparativa lo explica, aunque nos quite una ventaja.

## Lo que no está comprobado

- Safari, Firefox y un teléfono real.
- Los textos en inglés, por una persona nativa.
- El aviso a IndexNow: hasta que esta versión esté publicada no hay clave que puedan leer.
- Que Google las indexe o las coloque arriba. Tarda semanas y no depende solo de esto.
