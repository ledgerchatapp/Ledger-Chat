# PROMPT · El logo de vidrio y el modo oscuro, en todo el sistema

> Versión 2 · 1-ene-2027 · escrito sobre `main` en `80e5969`. El Encargo 1 está hecho: `docs/audit/VERIFICATION_2027-01-01_LOGO_DE_VIDRIO.md`.
> `CLAUDE.md`, `docs/plan/PROTOCOLO_MAESTRO.md` y `docs/design/BRAND.md` mandan sobre este documento, salvo en lo que el operador cambia hoy (Parte 2).

## Qué se pide

1. El logo de Ledger Chat pasa a ser **Lente** (vidrio ahumado sobre claro) en todos los sitios donde sale el logo.
2. En Ajustes hay un interruptor de **modo oscuro**. Es opcional y está apagado por defecto. Al encenderlo, todo el sistema pasa a oscuro y el logo pasa a ser **Noche**.
3. Nada a medias: ni una pantalla clara dentro del modo oscuro, ni un logo antiguo, ni un cambio en el modo claro que no sea el logo.

**Nadie puede prometer cero errores.** Lo que se exige es que cada clase de fallo tenga una medida que la encuentre sola, que se pase por las 136 pantallas de `PAGES` en los dos modos, y que lo no comprobado esté escrito como no comprobado.

## Para arrancar

Abre Claude Code en la raíz del repositorio, en Linux y en modo automático. Un encargo cada vez; cada uno es una rama y un PR. El siguiente empieza cuando el anterior está en `main`.

**Encargo 1 · El logo**

```text
/goal Lee entero docs/plan/PROMPT_LOGO_DE_VIDRIO_Y_MODO_OSCURO_2027-01-01.md y haz la Parte 5: Lente en todos los sitios donde sale el logo.
Todavía no hay modo oscuro: los archivos de Noche entran en el repositorio, pero ninguna pantalla los enseña.
Recorre la tabla de la Parte 5 fila a fila y marca cada una con su prueba: captura, test o decodificador. Después busca lo que la tabla no tenga.
Prohibido: cambiar el trazado del logo, tocar textos legales, fusionar.
Se cumple cuando ningún archivo servido enseña el logo plano como icono, los QR se leen con un decodificador de verdad y la CI del PR está en verde.
```

**Encargo 2 · La base del modo oscuro**

```text
/goal Sigue docs/plan/PROMPT_LOGO_DE_VIDRIO_Y_MODO_OSCURO_2027-01-01.md, Partes 4 y 6: el interruptor, la paleta y el arranque sin destello.
Empieza por la comprobación de que el modo claro no cambia ni un color.
El interruptor queda detrás de NEXT_PUBLIC_DARK_MODE, apagado en producción, hasta cerrar el Encargo 4.
Prohibido: usar la clase .dark, usar variantes dark: de Tailwind, leer los ajustes `theme` que ya existen, tocar el código de un archivo de protected-surfaces.json.
Se cumple cuando el cambio es instantáneo, sobrevive a recargar sin destello, llega a las otras pestañas y dispositivos, y el modo claro es idéntico al de main salvo el logo.
```

**Encargo 3 · Lo que la base no alcanza**

```text
/goal Sigue docs/plan/PROMPT_LOGO_DE_VIDRIO_Y_MODO_OSCURO_2027-01-01.md, Parte 7, de la fila que más pantallas toca a la que menos.
Arregla la causa, no la pantalla: una variable de la hoja antes que una regla, una regla antes que un componente.
Después de cada fila, repite las medidas de la Parte 8 en las pantallas afectadas, en los dos modos.
Se cumple cuando cada fila de la Parte 7 está hecha o tiene escrita la razón por la que se queda igual.
```

**Encargo 4 · Medirlo todo y encenderlo**

```text
/goal Sigue docs/plan/PROMPT_LOGO_DE_VIDRIO_Y_MODO_OSCURO_2027-01-01.md, Partes 8 y 9.
Pasa todas las medidas por las 136 pantallas de PAGES, en móvil y ordenador, en claro y en oscuro. Abre cada captura que un programa señale y decide mirando.
Arregla la causa de cada aviso. Cada arreglo lleva una prueba que falla sin él: enséñalo.
Escribe el informe, quita NEXT_PUBLIC_DARK_MODE y abre el PR. No lo fusiones.
Se cumple con la lista entera de la Parte 9.
```

---

## 1. El kit

Lo que venía en el kit está ya en el repositorio:

| Dónde | Qué es |
|---|---|
| `scripts/brand/glass-logo/` | El programa que dibuja Lente y Noche. `python3 scripts/brand/glass-logo/render.py .` escribe otra vez todos los archivos del logo, menos los de Android, que salen de `scripts/android/generate.mjs` |
| `assets/ios-icon/` | Las cuatro capas planas para el icono de iPhone, para cuando haya app de iPhone |
| `docs/plan/DECISIONES_2027-01-01.md` | Las decisiones de la Parte 2 |

## 2. Lo que decide el operador

Estas decisiones son del 1-ene-2027 y cambian reglas anteriores. Están en `docs/plan/DECISIONES_2027-01-01.md`.

| | Decisión | Qué regla cambia |
|---|---|---|
| D-1 | El logo por defecto es Lente | «El logo no se toca» (23-dic-2026). El trazado sigue intacto; cambia el material |
| D-2 | Hay modo oscuro, opcional, en Ajustes. Por defecto, claro | «Un solo tema claro» en `ledger-tokens.css`, `globals.css`, `tailwind.config.ts` y `BRAND.md` |
| D-3 | En modo oscuro el logo es Noche, en todo el sistema | |
| D-4 | La wallet privada y el carné también se ven en oscuro | Solo cambia cómo se pintan. El código de los 36 archivos protegidos no se toca |

Lo que sigue son propuestas. Valen mientras el operador no diga otra cosa:

| | Propuesta | Por qué |
|---|---|---|
| P-1 | Dos opciones, Claro y Oscuro. Sin «Automático» | Es lo que se ha pedido. «Automático» pondría en oscuro a quien no lo eligió |
| P-2 | El oscuro usa la paleta de la marca: fondo `#141900`, superficie `#1c220a`, letra `#fff9f2` | Ya la usan los temas oscuros del chat y pasa `check:brand`. Es un negro oliva; el fondo de Noche es un negro algo más azul |
| P-3 | En oscuro, el tema de chat Classic se ve como Ink. Un tema que la persona haya elegido se respeta | El tema elegido es suyo |
| P-4 | El interruptor también está en el pie de la portada, los documentos y `/connect` | Ajustes solo lo ve quien ha entrado |

## 3. Lo ya comprobado

Medido el 1-ene-2027, antes de empezar, en una copia de `80e5969` con una primera versión de la base, en desarrollo local, a 390 px y sin base de datos.

| Comprobación | Resultado |
|---|---|
| Modo claro, color a color, en las 53 hojas de estilo y en lo que genera Tailwind | Idéntico |
| Lista de chats en oscuro, 38 textos | 1 aviso: el filtro activo «All» |
| Conversación en oscuro, 29 textos, con Classic visto como Ink (P-3) | 2 avisos: la cita dentro de la burbuja enviada |
| Ajustes en oscuro, 41 textos | 0 |
| `/connect` en oscuro, 78 textos | 13 avisos: la hoja tiene variables propias |
| Portada en oscuro, 288 textos | 235 avisos: la hoja tiene variables propias |
| `npm run check:brand` | Pasa |
| Pruebas de marca, diseño, panel y ajustes | 522 de 522; `user-settings-write.test.ts` no se pudo ejecutar allí, tampoco sin el parche |
| Peso del CSS global | 35,3 → 37,0 KB gzip. El tope de la portada móvil es 68 y estaba en 65,1 |
| Trazado de las capas del logo frente al SVG oficial | 99,97 % |

**No comprobado:** una compilación de producción, ningún teléfono, Safari ni Firefox, el ordenador, las otras 131 pantallas y el lector de QR con el logo nuevo.

## 4. Cómo funciona la base, y por qué así

Hay 6.097 colores escritos a mano: 2.781 en clases de Tailwind, 1.464 en hojas de estilo y 1.852 en código. Cambiarlos pantalla a pantalla son 300 archivos y un error en cada esquina.

`scripts/theme/dark-colours.cjs` trabaja al compilar los estilos, después de Tailwind. Cada color de la marca se convierte en una variable con el mismo color de reserva:

```css
.text-\[\#141900\] { color: rgb(var(--t-141900, 20 25 0) / 1) }
```

- En claro nadie define la variable, así que cada regla pinta lo que pintaba.
- En oscuro, `app/theme-dark.css` las define todas, una vez, en `:root[data-theme="dark"]`.
- El papel del color va en el nombre: `t` letra, `b` fondo, `l` línea. La tinta como letra pasa a papel; un velo de tinta sobre la pantalla se queda oscuro.
- Los colores escritos en código no pasan por aquí. Son la Parte 7.

**Trampas que ya han aparecido:**

1. **`theme` no se puede usar.** `useSettingsStore` lo trae como `'dark'` por defecto y `ui-store` como `'system'`, aunque la app siempre ha sido clara. Está guardado en los dispositivos de la gente: quien lo conecte pone en oscuro a todo el mundo de golpe. El ajuste nuevo se llama `appearance`.
2. **No se usa la clase `.dark`.** `app/globals.css` tiene dos bloques (sobre las líneas 796–890 y 900–990) que la devuelven a claro con `!important`. Se usa `data-theme`. Los dos bloques se retiran cuando una búsqueda demuestre que nadie pone `.dark`.
3. **Las 61 variantes `dark:` están muertas** a propósito (`tailwind.config.ts`). Se quedan así.
4. **`white` es Papel y `black` es Tinta** en esta configuración de Tailwind. `text-white` sobre una foto o un vídeo se vuelve oscuro: en esos sitios el contenedor lleva `data-tone="fixed"` (Parte 7).
5. **`applyDOMClasses`** escribe `data-theme="light"` y dos colores en `<html>` cada vez que se sincronizan los ajustes. Hay que cambiarlo, o el oscuro dura un segundo.
6. **El vidrio oscuro ya existía**, bajo `[data-ld-tone="dark"]`. El parche lo extiende a toda la app; no se dibuja otro. `dark-theme-board-230.test.ts` lee esas reglas por su texto exacto: los selectores nuevos van delante de los que hay.
7. **El código QR es siempre oscuro sobre blanco**, también en modo oscuro.
8. **Los mapas de bits de Lente no tienen el borde de luz en los iconos cuadrados.** Es a propósito: el sistema recorta y pone el suyo.

## 5. El logo, sitio por sitio

Primero se ponen los archivos nuevos en su sitio. Con eso cambian solos los sitios que piden un archivo por su ruta.

| Sitio | Qué hacer |
|---|---|
| `components/shared/LedgerChatLogo.tsx`: dentro de la app, unos 20 sitios, de la cabecera a las llamadas | Hasta 32 px, SVG en línea con el dibujo de `ledger-chat-icon-small.svg` y sus colores en variables CSS: sin petición y sin destello. Por encima, `logo/app/lente-192.webp` como fondo. En el Encargo 2, el modo elige Noche desde CSS, no desde React. La interfaz del componente no cambia |
| `app/global-error.tsx` | No carga las hojas globales. Comprobar que el logo sale ahí sin ellas |
| Pantalla de apertura: `BootMark.tsx`, `PadlockLoader.tsx`, `<link rel="preload">` del `layout` y la lista `SHELL` de `public/sw.js` | `boot-mark.webp` en claro y `boot-mark-dark.webp` en oscuro. Las dos en `SHELL`. Se precarga solo la que toca |
| Pestaña: `favicon.svg`, `favicon-16x16.png`, `favicon.png`, `favicon.ico`, `app/icon.*` | Por ruta. En oscuro, Parte 6 |
| App instalada: `icon-192`, `icon-512`, `icon-maskable-*`, `apple-touch-icon`, los dos manifiestos y `android/app/src/main/res/raw/web_app_manifest.json` | Por ruta. Ver Parte 10 |
| Android: `mipmap-*/ic_launcher.png` e `ic_maskable.png` | Por ruta. Sube `appVersionCode`. El icono de avisos y el monocromo son siluetas y no cambian |
| `TuringShieldGate.tsx:989`, `AboutPanel.tsx:77`, `PWAInstallBanner.tsx:109` | Usan una imagen suelta. Pasan a `LedgerChatLogo`, para que sigan el modo |
| Código QR: `BrandedQr.tsx`, `lib/chat/brandedQr.ts` y el PNG que se guarda | La ruta no cambia (`ledger-chat-mark.svg`). Siempre Lente, sobre el círculo blanco. Decodificar los siete marcos a tamaño real, al 40 % y al 22 % |
| Avisos: `sw.js`, `wake-sw.js` y `favicon.ico` en las notificaciones | Por ruta |
| Terceros: `config/appkit.tsx`, `PersonhoodVerify.tsx:241` y los datos JSON-LD del `layout` | Por ruta. Siempre Lente |
| Correos: `mail/mark.png` | Por ruta. Siempre Lente; los correos no cambian de modo |
| Tarjetas para redes y README: `assets/og/source/card.html`, `assets/readme/hero.html`, `assets/launch/` | Volver a generarlas con sus programas |
| Instalador del agente: `packages/ledgerchat-agent/installer/icon.ico` e `icon.png` | Por ruta |
| `/docs/brand`, `docs/BRAND_ICON.md`, `docs/design/BRAND.md` y la línea del logo en `CLAUDE.md` | Contar Lente y Noche, con sus descargas. El trazado y el significado (dos burbujas y el cruce en oro) son los mismos |
| `app/favicon.png`, 1024 px | No lo nombra ninguna línea encontrada. Comprobar y borrar, o sustituir |

Al copiar los archivos fallan dos pruebas, las dos en `ledger-chat-logo.test.ts` (comprobado): las huellas de 15 archivos, y la que busca `#f5d57f` en el icono pequeño, que ahora lleva el oro plano. Se reescriben citando la D-1; no se borran. Se añade una: **ningún archivo servido ni ningún componente contiene el dibujo plano como icono**, comparando imágenes como hace `one-logo.test.ts`.

## 6. El interruptor

**Dónde.** Ajustes › Chat appearance › «Appearance and themes», primera fila, antes del idioma. Dos botones, Light y Dark, como un grupo de opción única con su nombre, cada uno con una miniatura y su logo. Fila propia en el buscador de ajustes. Y el pie de las páginas públicas (P-4).

**El ajuste.** `appearance: 'light' | 'dark'` en `lib/settings/schema.ts`, con `'light'` por defecto y su línea en `effects.ts`. Así se sincroniza entre dispositivos. Una copia en `localStorage`, `ledger_appearance`, para pintar antes de que llegue nada: el prefijo hace que «Borrar todos los datos» también la quite.

**Un solo módulo**, `lib/theme/appearance.ts`, lee, escribe y avisa. Nadie más toca `data-theme`. `applyDOMClasses` deja de hacerlo.

**Sin destello.** Lo primero del `<head>`, con el `nonce` de la página, porque la política de seguridad no deja otra cosa:

```js
(function(){var e=document.documentElement,d=false;try{d=localStorage.getItem('ledger_appearance')==='dark'}catch(_){}
e.setAttribute('data-theme',d?'dark':'light')})()
```

El servidor manda `data-theme="light"`, para quien no tenga JavaScript.

**Al cambiar:**

- `data-theme`, `color-scheme` y `<meta name="theme-color">` (`#FFF9F2` o `#141900`) en el mismo momento. Next.js reescribe las etiquetas del `<head>` al navegar: hay que volver a ponerlas, como ya hace el guion del `viewport`.
- El icono de la pestaña pasa a `favicon-dark.svg` y `favicon-dark-32x32.png`.
- Las transiciones se apagan un fotograma. Si no, cada tarjeta cambia a su ritmo.
- El motor de vidrio ya vigila `data-theme` y vuelve a leer los colores; comprobarlo en los tres niveles (`full`, `lite` y `solid`).
- Las otras pestañas se enteran por el evento `storage`.

**Accesibilidad.** Las reglas `.ld-contrast-more` tienen que ganar a las del modo oscuro. Foco visible, `forced-colors` y «reducir transparencia», en los dos modos.

**Textos.** En inglés en el código y traducidos a es, de, ru y zh en `lib/i18n/messages/*.d/`. Decir en el informe que no los ha leído un nativo.

**Pruebas que dicen «un solo tema claro»** y cambian con esta decisión: `dashboard/visual-rules.test.ts` y el comentario y la regla de `ledger-ds.test.ts`. Siguen prohibiendo `prefers-color-scheme` y que un componente elija color preguntando por el modo.

## 7. Lo que la base no alcanza

| Qué | Dónde | Cómo |
|---|---|---|
| **Hojas con variables propias** | `site.module.css` (11), `dashboard.module.css` (14), `ConnectView.module.css` (12), `BetaGateView.module.css` (9), `status.module.css` (6), `activities.module.css` (26, ya tiene su bloque oscuro) | Un bloque `:global(:root[data-theme="dark"]) .root { … }` por hoja, con los valores de `theme-dark.css`. Va lo primero: la portada y `/connect` salen casi enteras con esto |
| **Colores en código** | Unos 320 en unos 70 archivos, sin contar temas, regalos, stickers ni juegos. Los primeros: `callPip.ts`, `SignaturePreview`, `ProofSequence`, `wallet-store`, `Medallion`, `useSettingsEffect`, `app/alpha` | `var(--hl-…)` o `currentColor`. En un `<canvas>`, leer la variable al pintar y repintar al cambiar |
| **Burbujas del chat** | `MessageBubble`, citas y pies de foto: `text-white/85` sobre el color del tema | El color de la letra sale de `--lc-on-accent`, no de `white` |
| **Siempre oscuro, en los dos modos** | Cámara, editor de fotos, visor de fotos y vídeo, historias, llamadas con vídeo, la isla de actividades y los 9 archivos con `bg-black` sin transparencia | `data-tone="fixed"` en el contenedor, que devuelve las variables a `initial` |
| **Siempre claro** | El QR y su marco, `SignaturePreview` si enseña un documento, lo que se imprime (`/brief`), los PDF y los correos | `data-tone="fixed"`. En `@media print`, siempre claro |
| **Temas y fondos de chat** | `lib/chat/themes.ts`, `wallpapers.ts` | P-3. `findChatTheme` sigue siendo pura: el modo entra como argumento. La muestra de Classic en el selector enseña lo que se va a ver |
| **La portada** | Los 366 fotogramas de `landing/duo`, las maquetas y los vídeos llevan el papel pintado en los bordes | Mirar uno a uno. O un marco claro intencionado, o volver a generarlos con `scripts/landing/`. Nunca un halo claro sobre negro |
| **Imágenes con fondo claro** | Diagramas de `/docs`, capturas de prensa, tarjetas de `/everything` | Borde de 1 px y esquina redondeada, sin invertir colores |
| **Marcas de otros** | Aztec, Ethereum, ZKPassport, Google Play, wallets y tokens | Aztec: el archivo `-paper`, desde `AztecWordmark.tsx`. Los demás, en su ficha clara |
| **Ventana de las wallets** | `config/appkit-window.ts:106` | `themeMode` según el modo, también al cambiar con la ventana abierta |
| **Animaciones** | Cuatro Lottie en `public/lottie` | `scripts/brand/lottie.mjs` ya las recolorea: sacar la versión oscura |
| **Avatares sin foto** | `lib/brand/person.ts` | Los mismos colores en los dos modos: son la identidad de la persona. Comprobar que no se pierden sobre `#141900` |
| **Android** | `CallActivity.java` pinta papel y tinta fijos; `NearActivity.java:67` sigue el modo del teléfono; las barras de `twa-manifest.json` también | Ver Parte 10. Como mínimo, que la app clara en un teléfono oscuro no tenga una barra negra sin querer, y al revés |
| **Wallet privada y carné** | 36 archivos protegidos | Cambian de color solos al compilar. Cualquier cosa que quede mal se arregla en `theme-dark.css`. Si no se puede, se para y se pregunta |

`data-tone="fixed"` es una regla de `theme-dark.css` que pone a `initial` cada `--t-*`, `--b-*` y `--l-*` y devuelve los `--hl-*`, `--ld-*` y `--lg-*` a su valor claro. Una prueba comprueba que no falta ninguna.

## 8. Cómo se mide

Los programas ya existen. Se les añade `THEME=light|dark`, que guarda `ledger_appearance` antes de abrir la página.

| Clase de fallo | Medida |
|---|---|
| El modo claro ha cambiado | El color calculado de cada elemento, `main` contra la rama, en las 136 pantallas. Cero diferencias fuera del logo |
| Una letra no se lee | `brand-audit.mjs` en los dos modos: 4,5 a 1, o 3 a 1 en letra grande |
| **Una superficie clara en modo oscuro** | Medida nueva en `visual-audit.mjs`, `bright`: una caja de más de 200 × 60 px con luminancia mayor de 0,6 que no esté en `data-tone="fixed"` |
| Un logo que no es el del modo | Medida nueva, `logo`: qué dibujo enseña cada `[aria-label="Ledger Chat"]` y qué archivo pide el navegador |
| Destello al cargar | El primer fotograma pintado con el modo oscuro guardado, con la red lenta de `slow-link.mjs`, en `/`, `/connect`, `/chat` y `/docs`. Ninguno con fondo claro |
| Texto cortado, encima o fuera de la pantalla | `visual-audit.mjs`, `text-fits.mjs` y `large-text.mjs`, en los dos modos |
| El código QR no se lee | `scripts/qr/check-branded-qr.py` y el decodificador sobre las capturas en los dos modos |
| La web pesa más | `mobile-budget.mjs`. El CSS no pasa de 68 KB gzip. Si pasa, se acortan los nombres de las variables |
| Safari | `landing-webkit.mjs` y `settings-webkit.mjs` |

**Lo que el programa no ve, se mira:** letra sobre foto, degradado o vidrio. Una hoja de contactos con las 136 pantallas en oscuro, abierta entera.

## 9. Cuándo está hecho

- [ ] Cada fila de las Partes 5 y 7, con su prueba o con la razón por la que se queda igual.
- [ ] Las medidas de la Parte 8, antes y después, en la misma tabla, en los dos modos.
- [ ] Cambiar de modo en cada estado que tiene algo abierto: una hoja, un menú, una llamada, un pago a medias, un mensaje a medio escribir. No se cierra ni se pierde nada.
- [ ] Encender el modo oscuro, cerrar sesión, entrar con otra cuenta y borrar los datos: cada caso hace lo que dice el informe.
- [ ] Un dispositivo con los ajustes antiguos guardados (`theme: 'dark'`) se abre **en claro**.
- [ ] Cada defecto arreglado, puesto otra vez a propósito, hace fallar alguna prueba.
- [ ] `check:brand`, `check:patterns`, `check:copy`, `check:chrome`, tipos, `next build` y todas las pruebas: ningún fallo nuevo respecto a `main` en la misma máquina.
- [ ] Las huellas de `protected-surfaces.json`, iguales.
- [ ] `BRAND.md`, `BRAND_ICON.md`, `NORMA.md`, `/docs/brand`, el registro de cambios y `CLAUDE.md` dicen lo que hay.
- [ ] El informe dice qué no se ha comprobado.

**Para volver atrás:** un `revert` del PR del Encargo 4 deja el interruptor oculto. El logo va en su propio PR.

## 10. Lo que no puede hacer una web

El icono de la pantalla de inicio **no cambia con el interruptor de dentro de la app**. Lo pone el sistema:

- **App web instalada:** el manifiesto tiene un solo icono. Será Lente.
- **Android:** el icono va dentro del paquete. Un icono oscuro según el teléfono depende del lanzador de cada marca; sin probarlo, no se promete.
- **iPhone:** cuando haya app, Icon Composer guarda Lente para claro y Noche para oscuro en un solo archivo, y el iPhone elige según su propio modo. Las capas están en `ios-icon-composer/`.

Dentro de la app, en la pestaña del navegador y en la pantalla de apertura, sí sigue al interruptor.

## 11. Lo que necesita al operador

| Paso | Qué se tiene que ver |
|---|---|
| En un iPhone y un Android, encender Oscuro, cerrar la app del todo y abrirla | Ni un fotograma blanco, Noche en la apertura |
| Recorrer chats, una llamada, un pago de prueba, la wallet y el carné en oscuro | Todo se lee. Anotar lo que no guste, también por gusto |
| Leer el QR de entrar desde otro teléfono, en los dos modos | Se lee a un brazo de distancia |
| Un teléfono en modo oscuro con la app en claro, y al revés | Las barras de arriba y abajo van con la app |
| Publicar en Google Play la versión con el icono nuevo | Lente en la ficha y en la pantalla de inicio |
