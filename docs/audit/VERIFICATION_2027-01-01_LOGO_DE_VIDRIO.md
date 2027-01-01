# El logo en vidrio, en todos los sitios (1-1-2027)

Revisión interna, no una auditoría externa. El encargo: `docs/plan/PROMPT_LOGO_DE_VIDRIO_Y_MODO_OSCURO_2027-01-01.md`, Encargo 1. La decisión: `docs/plan/DECISIONES_2027-01-01.md`, D-1. Hecho sobre `main` en `0584f8282`.

## Qué cambia

El logo es el mismo dibujo, en vidrio («Lente»). El trazado no se mueve. No cambia ninguna otra cosa de la interfaz.

## Sitio por sitio

| Sitio | Qué se ha hecho | Cómo se sabe |
|---|---|---|
| Dentro de la app, `LedgerChatLogo` y todo lo que la usa | Vector siempre; por encima de 32 px, el vidrio encima | Capturas de la app: bloqueo, elegir chat, tarjeta del código, aviso de llamada |
| Pestaña del navegador | `favicon.*`, `app/icon.*` | Tamaños y trazado, en `ledger-chat-logo.test.ts` |
| App instalada | `icon-*`, `icon-maskable-*`, `apple-touch-icon`. Los manifiestos no cambian de ruta | La misma prueba |
| Pantalla de apertura | `boot-mark.webp` | La misma prueba, y pesa menos de 20 KB |
| Ajustes › Acerca de, el aviso para instalar y la pantalla del PIN | Usaban una imagen suelta. Ahora usan el componente | `git grep` no encuentra otra |
| Códigos QR, en pantalla y en el PNG que se guarda | El centro lleva el logo nuevo | `scripts/qr/check-branded-qr.py`: 36 de 36, a tres tamaños. Con el logo anterior, 36 de 36 |
| Correos | `mail/mark.png` | `no picture is left with the flat drawing` |
| Tarjeta para redes, README | Redibujadas con `render.py` y `readme-images.mjs` | Miradas |
| Portada: el teléfono que se pliega | Los 181 fotogramas, en sus dos tamaños, y las dos imágenes quietas, con `duo_redress.py` | La pantalla de dentro solo cambia en el hueco del logo, 82 × 83 px. La de fuera no lo lleva y no cambia |
| Portada y prensa: las capturas de la llamada | Hechas otra vez | Solo cambian unos 410 píxeles de cada una, los del logo |
| Instalador del agente | `icon.png`, `icon.ico` | La prueba del dibujo plano |
| Android | 1.2.1 (7), con `scripts/android/generate.mjs` | `test/unit/android` |
| `/docs/brand` y sus cuatro traducciones, `BRAND.md`, `BRAND_ICON.md`, `CLAUDE.md` | Cuentan lo que hay | `test/unit/i18n/docs-coverage.test.ts` |
| iPhone | Cuatro capas planas en `assets/ios-icon/` | Encajan con el vector oficial: 99,97 % |

Se borra `app/favicon.png`, 1024 px con el logo plano: no lo nombraba nada.

## Las pruebas que cambian

`ledger-chat-logo.test.ts` guardaba la huella de 15 archivos para que el logo no cambiara sin una decisión. La decisión es la D-1, y las huellas son las nuevas. Se añaden tres pruebas: que el trazado es el mismo en los diez sitios donde está escrito, que ninguna de las doce imágenes servidas lleva el dibujo plano, y que el vidrio solo sale por encima de 32 px. La segunda se ha visto fallar poniendo otra vez el icono anterior.

`one-name.test.ts` ya no necesita la excepción del componente: el nombre anterior estaba en un comentario y se ha ido con él.

## No verificado

- **Ningún teléfono.** Ni el icono en una pantalla de inicio, ni la app de Android 1.2.1 instalada.
- Safari y Firefox.
- El vídeo `public/landing/duo/film.mp4`: enseña la app con el logo plano, muy pequeño. Su generador es otro (`scripts/landing/duo-film`) y no se ha vuelto a hacer.
- Icon Composer: las capas no se han abierto en un Mac.
- Las frases nuevas en alemán, ruso y chino las ha escrito un modelo; no las ha leído un nativo.

## Para el operador

1. Volver a subir `assets/og/ledgerchat-og.jpg` no hace falta: se sirve sola. X y WhatsApp guardan la tarjeta anterior unos días.
2. Android: firmar y subir la 1.2.1 cuando quiera el icono nuevo en Google Play. El icono de la ficha se cambia a mano en Play Console: `node scripts/play/icon.mjs` lo escribe en `docs/play/out/icon.png`.
