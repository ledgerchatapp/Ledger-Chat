# De dónde sale cada imagen, vídeo, sonido y letra

29 de diciembre de 2026. Lo que tiene origen y permiso escritos en el repositorio, y lo que no. Lo segundo lo tiene que resolver el operador: un revisor pregunta por ello, y las tiendas de aplicaciones también.

## Con origen escrito

| Qué | Dónde consta |
|---|---|
| Letras Geist, Geist Mono y Martel | `app/fonts/LICENSES.txt` |
| Emojis Twemoji | `public/fonts/twemoji/LICENSE.txt` |
| Marcas de Aztec y de Ethereum | `public/brand/README.md` y los de cada carpeta |
| Monedas (ETH, USDT, DAI, USDC) | `public/tokens/ATTRIBUTION.md`; son marcas de sus dueños |
| Teléfonos de la portada | `docs/design/IPHONE_DUO.md`: freeiphonemockup.com, uso comercial permitido, con la salvedad de los derechos de Apple sobre el diseño |
| Pegatinas Ledger, Lumi, Nubi & Sol y Spike | Dibujadas para la app: `scripts/stickers/build.ts` |

## Sin permiso escrito: para el operador

| Qué | Qué se sabe | Qué hace falta |
|---|---|---|
| Pegatinas Hoops, Hammy y Noel (40, **se ofrecen hoy**) | Los nombres parecen de Flaticon (`public/stickers/CREDITS.md`) | La licencia y su fecha, o los autores, o quitarlas de la oferta |
| Dos vídeos de manos con teléfono (`public/media/landing/`) | Los nombres parecen de Pixabay | El enlace de cada uno y su licencia |
| Animaciones de `public/lottie/` y las `.json` sueltas de `public/` | Hechas con LottieFiles; sin autor | El enlace de cada una, o rehacerlas |
| Imagen del átomo en el lector de códigos | El nombre dice Pngtree (`lib/constants/systemAssets.ts`) | La licencia, o cambiarla: la gratuita de Pngtree pide citar la fuente |
| La música de `public/landing/duo/film.mp4` | «Original score» en `docs/design/IPHONE_DUO.md`; no dice quién la hizo | Quién la hizo y con qué permiso |

## Lo que nadie usa

**31 de diciembre de 2026: borrado, por orden del operador.** También los dos vídeos de manos, las animaciones sueltas y los originales de las pegatinas. Lista y comprobación: `VERIFICATION_2026-12-31_PIN_LLAMADAS_LIMPIEZA.md`. Lo que sigue es como estaba.

`public/system-shots/logostoken/` son 568 logotipos de otras monedas, 67 MB de los 123 de `public/`. Ningún código los nombra, no hay permiso escrito y viajan en cada publicación. Hay otras carpetas pequeñas en el mismo caso (`stickers2`, `stickers3`, imágenes sueltas en la raíz). No se han borrado: lo decide el operador, porque una dirección de `public/` puede estar enlazada desde fuera.

**No verificado:** la licencia real de nada de la segunda tabla. Lo que se dice sale de los nombres de los archivos.
