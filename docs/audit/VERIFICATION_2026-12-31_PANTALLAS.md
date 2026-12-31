# Que se pueda leer y tocar en cualquier pantalla · 31-dic-2026

Revisión interna. Filas UI-01, UI-03, UI-05, UI-06 y UI-07 de `docs/plan/soberania/PROMPT_2_UNIFICADO.md`, y parte de UI-04.

**Lo peor que había:** en un canal de una comunidad, con el teclado del móvil abierto, quedaban **29 píxeles de 508** para leer. La cabecera, los canales, la publicación fijada y el aviso de «pública» no cedían sitio. Ninguna medida lo decía: no había texto cortado ni botón fuera.

## Qué cambia para quien lo usa

| Qué | Antes | Ahora |
|---|---|---|
| Leer un canal con el teclado abierto, 390 px de ancho | 29 px de 508 | La lista tiene siempre un 35 % del alto o más, y nunca menos de 120 px. En los siete tamaños |
| Quién puede leer lo que se escribe en un canal público | Tres líneas que quitaban sitio | Una línea que no desaparece nunca. Al tocarla se abre el aviso entero |
| Lo que salta al abrir `/status` | 0,52 en producción | 0 |
| Lo que salta al abrir un canal, los miembros, el panel | 0,09 a 0,19 · 0,58 · 0,20 | 0 · 0 · 0,001 |
| Entrar con un móvil tumbado, una tableta o una ventana estrecha | Todo pintado al 67 %, con letra de 7,7 px | A su tamaño. En un ordenador sigue al 67 %, que es como se diseñó |
| Mandos pequeños: volver, llamar, buscar, filtros, cerrar, unirse | 32 a 40 px, y respondían a eso | Se ven igual y responden a 44 px |
| El menú de la portada a 320 px | Salía cortado | Entero |
| Quien visita `/beta` u otra página sin haber entrado | Reown (WalletConnect) lo oía | Solo si ha usado una wallet aquí, o la va a usar |

## La regla, para que no vuelva

- **`scripts/ui/alcance.mjs`** abre cada pantalla en siete tamaños, tres de ellos con el teclado abierto o el móvil tumbado, y busca cinco cosas que nadie miraba: un mando tapado, uno fuera, uno donde el dedo no acierta, una lista sin sitio y lo que salta solo. `--self` siembra un fallo de cada clase y comprueba que los ve, y que no llama fallo a cuatro cosas que no lo son. En cada subida, `ui-shots.yml` lo pasa por doce pantallas.
- **`scripts/ui/superficies.mjs`** es el censo: 54 páginas y 76 hojas, menús y diálogos. Una prueba se pone en rojo si se añade uno que ninguna escena mira.

## Comprobado

| Qué | Cómo | Resultado |
|---|---|---|
| 136 pantallas en 7 tamaños, 952 veces | `node scripts/ui/alcance.mjs http://localhost:3100 out` sobre una compilación de producción, con sesión iniciada | De 764 avisos a 307, y después los retoques de abajo |
| Sitio para leer | La medida «room» | 0 avisos |
| Las doce pantallas que corre la CI, con todo dentro | `alcance.mjs`, 84 veces | 0 avisos, y 31 dejados con su motivo escrito en el propio medidor |
| Capturas abiertas y miradas | Canal en seis tamaños, lista y búsqueda, un chat, archivos, un miembro, una reunión, `/connect` en cuatro, documentación | Bien. La lista queda como estaba, un píxel más abajo |
| Tipos, patrones, textos, y 3.003 pruebas de lo tocado | `tsc`, `check:patterns`, `check:copy`, `vitest` | Pasan |

## Lo que queda, sin maquillar

- **17 de las 76 superficies no tienen escena:** nadie las mira. Están en `scripts/ui/superficies.json`, y la lista solo puede bajar.
- **El selector de emojis salta 0,32** la primera vez que se abre. Lo hace la librería. Es lo siguiente.
- Quedan mandos de 34 a 40 px en la cartera, los stickers y las reacciones. Las reacciones tienen ya su arreglo, que va aparte porque toca `MessageBubble.tsx`.
- Ajustes, a 1440, baja 0,05 mientras lee lo que hay en el dispositivo.
- **Solo Chromium.** Falta pasarlo por Safari y Firefox (UI-04, UI-12).
- **Ningún teléfono de verdad.** El teclado se simula acortando la página. El de un iPhone hace más cosas (UI-08).
- `/connect` en un ordenador se pinta al 67 % a propósito, y su letra más pequeña queda en 7,7 px. Es una decisión de diseño: la tiene el operador (D11).
