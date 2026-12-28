# Verificación, 28 de diciembre de 2026: la portada enseña los dos lados

Pedida por el operador. Revisión interna. Sin transacciones, sin tocar producción, claves, topes ni textos legales. Qué es y cómo está
hecha: `docs/LANDING.md`. De dónde sale: `docs/plan/PROMPT_PRODUCCION_Y_PORTADA_2026-12-28.md`, encargo A.

## Qué se ha comprobado

| Qué | Cómo | Resultado |
|---|---|---|
| Lo que dice es lo que hay | `test/unit/landing/{home,capabilities,claims-register,honest-landing}.test.ts` | Pasan. 34 funciones con su fichero; las tres sin probar en la calle lo dicen |
| El interruptor gira toda la página sin scripts | Chromium con JavaScript apagado, y `home.test.ts` | Correcto |
| Accesibilidad | axe 4 (WCAG 2.2 A y AA y buenas prácticas), con el interruptor a cada lado, a 393 y 1440 | 0 avisos. Antes de corregir: la tabla con papeles que no eran suyos y los pasos no leídos a 2,15:1 |
| Cinco idiomas, sin nada fuera de la pantalla | A 360, 390, 393, 951, 1440 y 1920 | Correcto. Se acortó un botón en ruso que se salía a 360 |
| Largo en un iPhone 15 (393 × 659) | Medido con los componentes de verdad, fuera de Next.js | Inglés 17.507 px (antes 18.248), español 17.789, alemán 17.981, ruso 18.017, chino 16.454 |
| JavaScript de la página | CI, `scripts/ui/mobile-budget.mjs` | 49,5 KB (antes 65,7; el límite es 60) |
| CSS de la página | CI, y `tailwindcss --minify` antes y después | 69,3 KB en #974, por encima de los 68. Se quitaron de `app/globals.css` 89 reglas cuyas clases no aparecen en ningún fichero del repositorio: 2 KB menos, ninguna regla nueva |
| El dedo por la página, en un iPhone 15 (WebKit) y un Pixel 7 lento | CI, `scripts/ui/landing-webkit.mjs` | Dentro del límite en las dos: 16,8 ms en el Pixel, ningún fotograma de más de 50 ms |
| Mayor pintado, teléfono simulado | CI, `lighthouse` | Nota de 0,63 a 0,68 (antes 0,54 a 0,56); rendimiento de 0,89 a 0,90 (antes 0,86 a 0,87) |
| La isla del iPhone 18 Pro | Contra la imagen que dio el operador, ampliada, y `ios-status-bar.test.ts` | Mismas medidas. Era gris y con una cámara tan ancha como la isla: venía pintada en el render |
| `/how-it-works` sigue entera | A mano, en ordenador | Igual, y además tiene ahora la historia de ZKPassport, que estaba en la portada |
| Tipos, estilo, marca, textos y patrones | `tsc`, `eslint`, `check:brand`, `check:copy`, `check:patterns` | Limpios. De `tsc` quedan los de Prisma, cuyo motor no se puede descargar aquí |

## Lo que se encontró por el camino

- **Los mensajes que desaparecen cuentan desde que se envían, no desde que se leen.** Cuatro textos decían lo contrario (#973). Con 15
  segundos, quien abre el chat un minuto tarde no llega a verlo. Cambiar el reloj es otra decisión.
- **Un teléfono en ruso bajaba 119 KB de textos** (35 comprimidos) que la página ya traía escritos. Ahora baja los doce que usan sus scripts.
- El borde blanco que se veía alrededor de una pantalla oscura: la foto del teléfono tiene la pantalla pintada de blanco.

## Sin verificar

- Un teléfono de verdad, Safari y Firefox en la mano, y un lector de pantalla con una persona.
- Que alguien que no conoce Ledger Chat la entienda. Es la prueba que más importa: cinco personas, un minuto, «¿qué hace esto?».
- Las traducciones: ningún hablante nativo de alemán, ruso o chino las ha leído.
- La cámara del iPhone Duo es la de su propio render; no se ha tocado.
