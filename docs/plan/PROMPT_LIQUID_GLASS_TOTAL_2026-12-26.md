# Prompt maestro: Liquid Glass en todo Ledger Chat

> Hecho el 26-dic-2026. Lo que se hizo, lo medido y lo que falta: `docs/audit/VERIFICATION_2026-12-26_LIQUID_GLASS.md`. Donde el resultado se aparta de este texto, manda el informe.

Versión 1, 26 de diciembre de 2026. Escrito sobre `main` en `6608a8e` y sobre `bilalgursen/liquid-glass` en `2107a389cc0afecacc98e94c3ebb935123eea4d9` (25-dic-2026, MIT).

Sitio en el repositorio: `docs/plan/PROMPT_LIQUID_GLASS_TOTAL_2026-12-26.md`.

---

## 0. Mensaje de arranque (copiar y pegar)

```
Eres el ingeniero de interfaz y de rendimiento de Ledger Chat. Tu encargo es llevar el cristal de
https://github.com/bilalgursen/liquid-glass a TODA la app: entrada, chats, llamadas, videollamadas,
historias, comunidades, ajustes, wallet, agentes, web pública y cada hoja, menú, diálogo y pestaña.
Debe quedar perfecto en la app de Google Play y no costar fluidez, batería ni legibilidad.

Sigue docs/plan/PROMPT_LIQUID_GLASS_TOTAL_2026-12-26.md. Antes de tocar nada:
1. Lee CLAUDE.md, ese prompt entero, docs/design/BRAND.md, docs/design/LIQUID_GLASS.md y, del kit,
   skills/liquid-glass/SKILL.md y references/layout.md.
2. Lee docs/audit/LIQUID_GLASS/ESTADO.md. Si no existe, empieza por la fase F0 y créalo.
3. Haz SOLO la fase que toque, con todas sus puertas. Si una puerta falla, para, escribe qué falló
   y qué hace falta, y no pases a la siguiente.
4. PRs pequeños, cada uno con capturas y medidas de antes y después. Sin push ni PR si el operador
   no lo ha pedido en la sesión.
"Funciona" significa test, medida o captura. Lo demás se escribe como "no verificado".
```

---

## 1. Qué significa «en todo»

- **Las 45 páginas de `app/` y todas las hojas, menús, diálogos, barras y pestañas** usan el mismo cristal. Ninguna pantalla se queda con el estilo antiguo.
- **Todo control que se toca** (botón, pestaña, interruptor, casilla, selector, deslizador, campo, menú) sale del kit o de su adaptador.
- **El contenido que se lee no es cristal.** Burbujas, filas de listas, textos legales y artículos van sobre fondo sólido, y el cristal flota encima: cabecera, dock, compositor, menús. Lo pide el propio kit («glass on the controls, plain panels»). Un lienzo por burbuja en una lista virtualizada arruinaría el desplazamiento.
- **Una pantalla está terminada** cuando cumple la matriz de §6 y las puertas de §9, no cuando «se ve bien».

Esta decisión del operador (26-dic-2026) sustituye dos líneas anteriores: «without WebGL» en `LiquidGlassFx.tsx` y «no glass for its own sake» en `BRAND.md` §8. Actualiza ambos textos con la fecha. El resto de `BRAND.md` sigue vigente.

---

## 2. Lo que ya se sabe (comprobado el 26-dic-2026)

| Hecho | Consecuencia |
|---|---|
| La app es Next 15.5.29 y React 19.2.7. En Google Play es una **TWA**: carga `ledgerchat.org` en Chrome, no en un WebView. `targetSdk` 36. | El kit, que es React + WebGL2, sirve tal cual. El cristal llega con el despliegue web; no hace falta otro AAB salvo que cambien iconos, splash o colores del sistema. |
| El motor del kit usa **un contexto WebGL2 compartido** y copia el resultado a un canvas 2D por superficie. Interruptor, casilla y deslizador usan otro. | El motivo del 5-dic para no usar WebGL («unos dieciséis contextos por página») no se aplica a este motor. El coste real es pintar el DOM de detrás y subirlo a la GPU. |
| El proyecto usa **Tailwind 3.4.19**; el kit exige **Tailwind 4**. Con la versión actual, 75 de sus clases no generan nada. Además, `scale-*` y `translate-*` salen como `transform`, y el kit anima las propiedades `scale` y `translate`. | Instalarlo sin más lo deja roto a medias y sin avisar. Es lo primero que se resuelve (F1). |
| **TypeScript 5.5.4** da 12 errores con el kit, uno en `dom-snapshot.ts`, que usa todo el motor. Con **5.9.3** da 0. | Subir TypeScript en F1. Nada de `@ts-ignore`. |
| `npm run check:brand` da **94 avisos en 28 archivos** del kit. | Añadir `components/liquid-glass/` a `NOT_OURS` en `scripts/brand/files.mjs`. Los colores de la marca se ponen desde el adaptador. |
| Peso, gzip, sin React: `GlassButton` 62,8 KB; base del chat (botón, grupo, tarjeta, pestañas, barra, campo) 95 KB; kit entero 302 KB. | La landing móvil tiene un tope de 60 KB de JS y ya usa 55,8: el kit **no puede** entrar en su carga inicial. |
| Los temas del chat van en `data-chat-theme` sobre `.chat-theme-wrapper`. El motor solo vigila `class`, `data-theme` y `style` de `<html>`, y `data-theme` dentro de `<body>`. | Al cambiar de tema, el cristal no se enteraría. Hay que reflejarlo también en `data-theme`. |
| `dark:` está desactivado en todo el proyecto. En Tailwind 4 vuelve a depender del modo oscuro del teléfono. | Definir la variante a mano (§5) y borrar antes las clases `dark:` muertas (N-05), o resucitarán. |
| El kit no atiende `prefers-reduced-transparency`. | Lo atiende el adaptador: con esa preferencia no se monta. |
| Ya existen cinco materiales CSS, `GlassTabs`, la gota y los niveles `full`, `lite` y `solid`. | No se tiran: pasan a ser el respaldo del kit. |
| `components/ui/GlassTabs.tsx` y el `GlassTabs` del kit se llaman igual. | Nunca importar el del kit fuera del adaptador. |
| El kit no trae hoja inferior ni campo de varias líneas. | Se construyen con sus piezas (`GlassLayer`, `GlassCard`) y el movimiento de `lib/ui/sheet-motion.ts`. |

---

## 3. Reglas que no se negocian

1. **El kit se copia, no se reescribe.** `components/liquid-glass/` es una copia exacta del commit de arriba. No se edita ni se «simplifica» el shader. Guarda el SHA y las sumas de los archivos, con un test que falle si cambian.
2. **Se copia del commit fijado, sin el CLI de shadcn.** El proyecto no tiene `components.json` y el CLI tocaría estilos y configuración. `@ui-sdk/core` y `@ui-sdk/react` van exactos en `0.1.0-beta.13`, con la que se construyó el kit, aunque haya una más nueva.
3. **Licencias.** Añade a `NOTICE` y a la pantalla de licencias el MIT del kit, los avisos MIT de `glass-surface.tsx`, `glass-tab-bar-motion.ts` y `glass-wave-*.ts`, y el Apache-2.0 de UI SDK.
4. **Solo cambia la piel.** Ni lógica de mensajes, llamadas, pagos, sesión o verificación. No se tocan `keys.ts`, `passkey.ts`, la derivación de cuentas, los topes de la beta ni la CSP. Ninguna transacción.
5. **Privacidad.** El cristal dibuja en un canvas lo que tiene detrás, y aquí eso son mensajes cifrados.
   - Nada sale del dispositivo: ni `toBlob`, ni `toDataURL`, ni registros, ni analítica con esas imágenes.
   - PIN, frase de recuperación, claves y códigos de vinculación usan el material CSS, nunca el kit, y quedan fuera de las capturas del motor. Comprueba en `dom-snapshot.ts` qué hace `data-glass-skip` antes de usarlo.
   - Confirma con una búsqueda que el kit no hace ninguna petición propia, salvo volver a pedir imágenes con CORS.
6. **Marca.** Papel, tinta y lima. Primario: `material="tinted"` en tinta con texto papel. Lima solo para lo encendido y nunca como texto sobre papel. Los controles que piden un color en hexadecimal lo reciben de `scripts/brand/palette.mjs`; el azul del kit no aparece.
7. **Nada se mueve solo.** Sin `GlassBadge` (su texto fluye siempre) y sin carruseles automáticos.
8. **Los avisos siguen en la isla** (`components/activities`). Se viste de cristal, pero no se añade `GlassToaster`: habría dos sitios para lo mismo.
9. **Ningún test se borra para que pase.** Si uno describe la decisión anterior, se reescribe con el motivo y la fecha.
10. **Textos por `useT`.** El kit trae etiquetas en inglés («Clear», «Volume», «Notifications»): pásalas siempre traducidas.

---

## 4. Decisiones del operador

Si no hay respuesta por escrito, vale la opción por defecto. No pares por ellas.

| N.º | Decisión | Por defecto |
|---|---|---|
| L1 | ¿Cambian también la tarjeta de la wallet privada y el ID dorado? Están protegidos desde el 13-dic por `protected-surfaces.test.ts`. | **NO.** Cristal en los controles y hojas de alrededor; la tarjeta y el ID, intactos. |
| L2 | Cristal general: `hybrid` (esmerilado, borde brillante) o `liquid` (transparente). | **`hybrid`**: se lee mejor sobre un chat. Uno solo en toda la app, con `GlassSurfaceProvider`. |
| L3 | Barrido de página (`sweepPage`) al entrar. | **SÍ**, solo al completar la entrada y con colores de la marca. |
| L4 | Pantalla de entrada con wallet de Ethereum (acceso hasta el 31-12-2026). | **No invertir en ella**: solo hereda los botones. |

---

## 5. Arquitectura: un adaptador, no mil cambios

Hay más de mil `<button>` en `app/` y `components/`. No se cambian uno a uno: se cambian las piezas por las que ya pasan y se migran a ellas los que van por libre.

```
components/liquid-glass/   copia exacta del kit (no se edita)
components/ui/glass/       adaptador: lo único que importa el kit
  GlassRuntime.tsx         proveedor, nivel, tema y carga diferida
  LcButton, LcTabs, LcSheet, LcMenu, LcDialog, LcField, LcSwitch, LcSlide…
lib/ui/glass-tier.ts       decide cuánto cristal hay
```

**Reglas del adaptador**

- **Misma API que hoy** en `ledger-ds`, `GlassTabs`, `CrystalNavBar`, `ConfirmDialog`, `ContextMenu`, `HeaderMenu`, `TopSheet`, `HumanSheet` y `CallChrome`. Por dentro usan el kit y las pantallas no se enteran.
- **`GlassTabs` propio:** conserva marcado, teclado y arrastre, y cambia su gota por `GlassLens`, que el kit ofrece para pestañas ajenas. Así cambian de golpe todas las barras.
- **Dock:** prueba `GlassTabBar`. Si no puede vivir separado de sus paneles, mantener la esfera de Comunidades, los contadores y el encogido al desplazar, usa `GlassLens` dentro del dock actual.
- **Un lint** (`no-restricted-imports`) prohíbe importar `@/components/liquid-glass` fuera de `components/ui/glass/`.
- **Carga diferida.** El servidor y el primer pintado dan el material CSS con el mismo tamaño, radio y texto. El kit se descarga después y toma el relevo sin mover nada (CLS 0).

**Niveles**

| Nivel | Qué se dibuja |
|---|---|
| `full` | Kit en todos los controles flotantes. `live` solo donde lo diga §6. |
| `lite` | Kit solo en el dock, la acción principal y la hoja abierta, sin `live`. El resto, CSS. |
| `solid` | Nada del kit: ni se descarga. Material CSS sin desenfoque. |

- Pasan directamente a CSS: `prefers-reduced-transparency`, colores forzados, ahorro de datos, falta de WebGL2 y pérdida repetida del contexto.
- Amplía `glass-tier.ts`: hoy solo mide al desplazar. Mide también al abrir hojas, al arrastrar pestañas y en llamada. Solo baja, nunca sube en la misma visita.
- Añade en Ajustes › Accesibilidad un control «Cristal: automático, reducido, desactivado», con su valor por defecto en `lib/settings/schema.ts`.

**Tema**

- Refleja `data-chat-theme` en `data-theme` (`light` o `dark`) en el mismo elemento y en el mismo momento.
- En Tailwind 4 define `@custom-variant dark` ligada a los temas oscuros del chat, no al teléfono.
- Prueba los cuatro cruces: teléfono claro u oscuro, con chat claro u oscuro.

---

## 6. Matriz de cobertura

Cópiala en `docs/audit/LIQUID_GLASS/COBERTURA.md`, con una fila por pantalla o componente y las columnas: estado, captura, medida y PR. En F0 complétala buscando en el código. **Ninguna fila puede quedar vacía al cerrar.**

### 6.1 Entrada y seguridad (F6)

| Superficie | Archivos | Cristal |
|---|---|---|
| Entrada, vincular dispositivo, unirse | `components/connect/*`, `app/join/[code]`, `components/link/*` | Un botón principal `tinted` y el resto `clear`; `GlassInput` para correo y códigos de texto. Al terminar, `sweepPage` (L3). En escritorio, `/connect` se escala al 67 % (`hl-zoom-67`): comprueba que la lente cae en su sitio. |
| Verificación, bienvenida, onboarding | `HumanGateCard`, `PersonhoodVerify`, `personhood/*`, `LedgerChatOnboarding`, `beta/*` | `GlassActionButton` para el paso que espera, con la promesa real. QR siempre en plano sobre blanco: debe escanearse. |
| PIN y claves | `chat/pin/*`, copia de seguridad | Solo CSS (§3.5). |

### 6.2 Chat (F3)

| Superficie | Archivos | Cristal |
|---|---|---|
| Dock y cabeceras | `CrystalNavBar`, `list/ChatListChrome`, `list/ChatListHeader`, `conversation/ConversationHeader` | Barra con lente. Acciones de cabecera en un solo `GlassButtonGroup`. |
| Lista, carpetas, archivados, contactos | `components/chat/list/*`, `SwipeableConversationRow` | Filas sólidas. Cristal en pestañas, acciones de deslizar y menú de la fila. |
| Compositor | `terminal/LedgerChatV2.tsx`, `ExpressionPicker`, `StickerPicker` | Una pieza de cristal con el `textarea` propio dentro; `+`, micrófono y enviar como botones. Sigue al teclado de Android sin un fotograma de retraso. |
| Burbujas y tarjetas de mensaje | `MessageBubble`, `PaymentCard`, `MeetingCard`, `RecordCard`, `LargeFileBubble` | Fondo sólido; los botones de dentro usan el adaptador en su versión CSS. |
| Menús y reacciones | `ui/ContextMenu`, `HeaderMenu` | `GlassMenu`, que nace del elemento tocado. |
| Buscador | `InChatSearch`, `LocalSearchResults`, `LedgerChatUserSearch` | `GlassSearch` con capas de chats, mensajes y personas. La búsqueda sigue siendo local. |
| Hojas | todas las `*Sheet` y `*Modal` de `components/chat` | `LcSheet`: cabecera y borde de cristal, cuerpo legible que se desplaza dentro. |
| Fechas | `ScheduleMessageSheet`, `ScheduleMeetingSheet`, `BurnTimerSheet` | `GlassDateReel`. |
| Fotos, vídeo, cámara e historias | `MediaViewer`, `InlineVideo`, `CameraSheet`, `PhotoEditorSheet`, `status/StoryViewer` | Cristal sobre la imagen. `live` solo si hay vídeo en marcha y los controles están visibles. |
| Comunidades | `components/communities/*`, `LedgerCommunitiesTab` | Igual que chat. |

### 6.3 Llamadas y videollamadas (F4)

| Superficie | Archivos | Cristal |
|---|---|---|
| Llamada entrante y saliente | `call/CallScreens`, `activities/Ring` | Aceptar y rechazar: dos botones grandes `tinted`, siempre visibles y con palabra. No se convierten en deslizador. |
| Controles en llamada | `call/CallChrome` (`CallDock`, «Más», reacciones) | **Una sola** pieza de cristal para toda la barra, con teclas normales dentro. Nunca una lente viva por tecla. |
| Espera, fallo y resumen | `CallWaitingCard`, `CallFailedSheet`, `CallSummarySheet` | Tarjeta u hoja de cristal. |
| Ventana flotante e isla | `activities/CallWindow`, `Island`, `LiveActivityLayer` | Borde de cristal sin `live`. La imagen en imagen del sistema no se toca. |

En una llamada manda la llamada:

- `live` solo en nivel `full`, con vídeo y con los controles a la vista. Al ocultarse, el cristal se desmonta.
- Si las estadísticas de WebRTC dan `qualityLimitationReason: "cpu"`, o caen los fotogramas enviados, la barra pasa a `tinted` hasta colgar.
- Compartir pantalla o llamada solo de voz: sin `live`.
- La cámara propia va espejada con `scaleX(-1)`: comprueba que el cristal la dibuja en el mismo sentido.
- Compara diez minutos de videollamada con y sin cristal: fotogramas enviados, batería y temperatura.

### 6.4 Ajustes (F5)

| Superficie | Archivos | Cristal |
|---|---|---|
| Todas las secciones y subpantallas | `LedgerSettingsFull`, `components/chat/settings/*`, `app/settings/**`, `components/settings/*`, `AgentsSettingsPanel`, `IdentitySettingsPanel` | `Switch`, `GlassSelect`, `Checkbox`, `RangeSlider`, pestañas y botones del adaptador. Filas y paneles, sólidos. |
| Aspecto | `ThemePickerSheet`, `WallpaperPickerSheet`, idioma | La vista previa enseña el cristal real sobre el fondo elegido. |
| Acciones graves | `DeleteAccountSheet`, `LinkedDevicesPanel` | `GlassDialog alert` y, para borrar la cuenta, `GlassSlideToConfirm`. |

### 6.5 Dinero, agentes y paneles (F7)

| Superficie | Archivos | Cristal |
|---|---|---|
| Wallet y pagos | `components/zk/**`, `NativeCryptoSendModal`, `SendTipModal`, `PaymentRequestComposer` | Respeta L1. Enviar dinero: `GlassSlideToConfirm` con la promesa real; importe, destino y comisión siempre en texto sólido. |
| Regalos | `components/gifts/*` | Controles de cristal. Con la escena 3D abierta, sin `live`: ya usa su propio WebGL. |
| Agentes, asistente, escáner, panel, operador, laboratorio, juego | `agents`, `assistant`, `scan`, `dashboard`, `operator`, `lab`, `play` | Barras, botones, menús y hojas. Tablas y gráficos, sólidos. |

### 6.6 Web pública (F8)

`/`, `brief`, `how-it-works`, `security`, `trust`, `privacy`, `terms`, `legal/*`, `docs/*`, `fees`, `protocol`, `status`, `support`, `verify`, `record`, `child-safety`, `account/delete`, `open-elsewhere`, `u`, `alpha` y `beta`, además de los estados de error, mantenimiento y sin conexión.

Cristal en cabecera, navegación, llamadas a la acción, índice y acordeones. El texto, sólido. En la landing móvil el kit se carga después del contenido principal y solo en `full`; los topes actuales no se suben.

---

## 7. Rendimiento

**Reglas**

- En reposo no corre nada: cero `requestAnimationFrame` y cero dibujos.
- Como máximo un cristal con `live` en pantalla.
- Como máximo 8 cristales del kit visibles a la vez en `full` y 3 en `lite`. Con hoja abierta, los de debajo no se repintan.
- Nunca dentro de una lista virtualizada, ni `backdrop-filter` en filas.
- Detrás del cristal, imágenes del tamaño justo y servidas con CORS; si no, el motor las omite.
- Carga por ruta: llamadas, ajustes y wallet traen solo sus piezas. Prohibido importar todo desde un índice.
- Al volver del segundo plano, Android puede haber tirado el contexto WebGL: el cristal vuelve solo o se queda en CSS, nunca en negro ni vacío.

**Topes**

| Medida | Tope | Origen |
|---|---|---|
| Landing móvil | JS ≤ 60 KB, CSS ≤ 68 KB | `scripts/ui/mobile-budget.mjs` |
| Lighthouse móvil | rendimiento ≥ 0,85, accesibilidad ≥ 0,95, TBT ≤ 100 ms, CLS ≤ 0,02, LCP ≤ 4 s | `lighthouserc.mobile.json` |
| JS añadido al chat | ≤ 100 KB gzip, diferido | propuesta |
| Desplazar, abrir hoja, arrastrar pestaña | 9 de cada 10 fotogramas ≤ 26 ms | `SLOW_FRAME_MS` |
| Respuesta al toque (INP) | ≤ 200 ms | propuesta |
| Contextos WebGL | ≤ 3 por página, sin contar la escena de regalos | propuesta, según `perf/budget.json` del kit |
| Memoria tras abrir y cerrar 50 hojas | vuelve a ±10 % del inicio | propuesta |

Los topes marcados «propuesta» se confirman con las medidas de F0. Bajarlos es libre; subirlos lo decide el operador.

---

## 8. Fases

Cada fase es una o varias PRs pequeñas y termina con sus puertas (§9) y `ESTADO.md` al día.

| Fase | Trabajo | Puerta propia |
|---|---|---|
| **F0. Partida** | Inventario completo en `COBERTURA.md`. Capturas y medidas de hoy en móvil y escritorio. Rama limpia sobre `main`. | Cada pantalla tiene su «antes». |
| **F1a. Base** | TypeScript 5.9 y Tailwind 4, **sin cristal todavía**: `@tailwindcss/postcss`, `@config` con la paleta actual, borrar `dark:` muertas y cambiar `npx tailwindcss` de `build:railway` por `@tailwindcss/cli`. | Capturas iguales a las de F0. Diferencia vista, diferencia explicada o arreglada. |
| **F1b. Kit** | Copia fijada, licencias, exclusiones de marca, adaptador, niveles, tema y banco de pruebas en `/chat?e2e=glass`. | El banco enseña cada pieza en los tres niveles y en cada tema. |
| **F2. Piezas comunes** | Botones, pestañas, dock, hojas, menús, diálogos, campos, interruptores. | Las pantallas heredan sin cambiar su código. |
| **F3–F8** | Chat, llamadas, ajustes, entrada, dinero y web pública, en ese orden (§6). | Todas sus filas cerradas. |
| **F9. Android** | §10. | Medido en teléfonos de verdad. |
| **F10. Cierre** | Quitar CSS y código que ya nadie usa, actualizar `LIQUID_GLASS.md`, `BRAND.md` y el registro de cambios. | Matriz al 100 %. |

**Plan B de F1a.** Si Tailwind 4 no pasa su puerta en un tiempo razonable, genera con Tailwind 4 una hoja aparte solo para el kit, sin reset, con la paleta de la marca y acotada a sus elementos. Cuidado: `text-white` o `scale-90` significan cosas distintas en las dos versiones, y menús y diálogos se montan fuera del árbol. Demuestra con capturas que no cambia nada ajeno. No mezcles los dos planes.

---

## 9. Puertas de cada PR

```bash
npm run check:brand && npm run check:chrome && npm run check:copy && npm run check:patterns
npx vitest run test/unit/ui test/unit/design test/unit/chat test/unit/brand --reporter=dot
node node_modules/typescript/bin/tsc --noEmit
npx next build
node scripts/ui/glass-tabs.mjs http://localhost:3100 glass-shots   # build con NEXT_PUBLIC_E2E_HARNESS=1
node scripts/ui/brand-audit.mjs http://localhost:3100
```

Además, por cada pantalla cambiada:

- [ ] Captura de antes y después en 360 × 800, 412 × 915 y 1440 × 900.
- [ ] Texto a 4,5:1 o más sobre el fondo más claro y el más oscuro posibles, incluidos fondos de chat con foto.
- [ ] Zonas táctiles de 48 px o más en Android, y 8 px o más entre dos cristales: más juntos, se funden.
- [ ] Teclado, lector de pantalla (TalkBack), texto al 200 %, movimiento reducido y transparencia reducida.
- [ ] Español, inglés y el idioma con las palabras más largas: nada se corta.
- [ ] Los tres niveles, sin WebGL2 y tras perder el contexto.
- [ ] Sin errores de hidratación ni avisos nuevos en consola.

---

## 10. Google Play

- Prueba la app **instalada desde la pista interna**, no solo Chrome. Al menos tres teléfonos: uno de 4 GB o menos, uno medio y uno de 120 Hz. Si falta alguno, escribe «no verificado».
- Comprueba barra de estado y de navegación, gesto de volver (cierra primero la hoja o el menú), teclado, giro, pantalla partida, plegables y ahorro de batería.
- Llamada con la pantalla apagada, en segundo plano y con el auricular: igual que antes del cambio.
- Teléfono sin Chrome o con él desactualizado (`fallbackType: customtabs`): la app se usa entera con el respaldo CSS.
- Colores del sistema en `android/twa-manifest.json` iguales a los de la interfaz. Si cambian, sube `appVersionCode` y prepara el AAB, sin publicarlo.
- Capturas de la ficha: rehacerlas con la interfaz nueva y contenido ficticio. No se publican sin el operador.
- Seguridad de los datos: el kit no debería cambiar la declaración. Confírmalo con la búsqueda de §3.5.

Nadie puede garantizar la aprobación de Google. Lo que se entrega es cada requisito con su evidencia.

---

## 11. Errores que ya se conocen

| Tentación | Qué hacer |
|---|---|
| Instalar el kit sobre Tailwind 3 porque «casi todo se ve» | F1a primero. |
| Escribir un shader o un `backdrop-filter` «parecido» | Usar la pieza instalada. |
| Cristal transparente sobre papel liso: parece una píldora gris | `material="tinted"`. |
| Cristal sobre cristal: botón del kit dentro de un grupo | `GlassButtonGroupItem`. |
| Texto largo o importe directamente sobre cristal | Fondo sólido debajo. |
| Un temporizador para que el botón «cargue» | Devolver la promesa real. |
| Subir un tope para que pase la puerta | Quitar cristal hasta que pase. |
| Leer `LedgerChatV2.tsx` entero (13.615 líneas) | Localizar y leer por tramos (`CLAUDE.md` §2). |

---

## 12. Terminado significa

- [ ] `COBERTURA.md` al 100 %, cada fila con captura, medida y PR.
- [ ] Ninguna pantalla importa el kit sin pasar por el adaptador, y la copia coincide con su SHA.
- [ ] Todos los topes de §7 cumplidos en compilación de producción y en tres teléfonos.
- [ ] Videollamada de diez minutos sin perder fotogramas frente a la de antes.
- [ ] Informe en `docs/audit/VERIFICATION_<fecha>_LIQUID_GLASS.md`: qué se hizo, qué se midió y qué queda «no verificado».
