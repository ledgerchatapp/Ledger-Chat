# Modo oscuro

Desde el 1 de enero de 2027. Decisión del operador: `docs/plan/DECISIONES_2027-01-01.md`, D-2.

![La misma app en claro y en oscuro: la portada, la lista, una conversación y los ajustes](dark-mode.webp)

## Qué ve la persona

- **Claro es lo de siempre y es lo que hay por defecto.** Nadie ve oscuro sin haberlo elegido. No se mira lo que prefiere el dispositivo.
- **Se cambia en Ajustes → Apariencia del chat**, con dos dibujos, y en el pie de las páginas públicas, con un interruptor.
- **La elección va con la cuenta.** Lo que se elige sin haber entrado queda en ese dispositivo y pasa a la cuenta al abrirla.
- **En oscuro el logo es Noche; en claro, Lente.** En la pantalla de inicio del teléfono el icono es siempre Lente: el sistema no deja que una web lo cambie. En iOS, el icono oscuro lo pondrá la app nativa.
- **El tema Clásico de los chats se ve como Tinta en oscuro**, con su nombre. Un tema elegido a mano no cambia.
- **Al imprimir, siempre claro.**

## Cómo funciona

| Pieza | Qué hace |
|---|---|
| `lib/theme/appearance.ts` | El único sitio que decide. Pone `data-theme` en `<html>`, guarda la elección y mueve el color de la barra y el icono de la pestaña |
| `scripts/theme/dark-palette.cjs` | El único sitio que dice qué color es cada color en oscuro |
| `scripts/theme/dark-colours.cjs` | Al compilar, convierte cada color de la marca en `rgb(var(--t-141900, 20 25 0) / 1)` |
| `app/theme-dark.css`, `app/logo-noche.css` | Los escribe `node scripts/theme/build.mjs`. No se editan a mano |
| `lib/theme/colours.ts` | Lo mismo para un color escrito en código: `words('#141900')`, `ground('#fff9f2')`, `line('#e8e8e6')` |
| `next.config.js` | La caché de compilación depende de la paleta. Sin eso, una hoja que nadie tocó vuelve de una compilación anterior y su pantalla se queda clara |

En claro nadie define esas variables, así que se usa el color que va tras la coma, que es el de siempre. Lo comprueba, hoja por hoja, `test/unit/theme/light-stays.test.ts`.

**La letra es lo que el color hace, no el color:** `t` texto, iconos y trazos; `b` fondos; `l` líneas; `v` una variable propia de un módulo de CSS. `#fff9f2` como fondo es una tarjeta y pasa a tinta; como texto va sobre tinta, que se ha vuelto papel, y también pasa a tinta.

## Qué escribir en una pantalla nueva

1. **Nada.** `text-[#141900]`, `bg-white`, `var(--ld-ink)` o una regla de CSS se escriben como siempre y siguen el modo.
2. Un color en código: `words()`, `ground()` o `line()`. No `'#141900'`.
3. Un color nuevo de la marca: se añade a `dark-palette.cjs` y se ejecuta `node scripts/theme/build.mjs`.
4. Lo que tiene que verse igual en los dos modos (un código que se escanea, una foto, una cámara, una llamada, una banda que ya era de tinta): `data-tone="fixed"` en su contenedor. Dentro, todo vuelve a su valor de claro.
5. Sobre lima el texto es siempre tinta. Lo hace la compilación.

No se usa la clase `.dark`, ni `dark:` de Tailwind, ni `prefers-color-scheme`, ni `theme` de `useSettingsStore` o de `ui-store`: esos dos llevan un año diciendo «dark» o «system» en dispositivos que siempre se han visto claros, y quien los lea pone oscura la app de todos.

## Medirlo

```
CHROMIUM=… PLAYWRIGHT_CORE=… node scripts/ui/dark-audit.mjs http://localhost:3000 capturas "" dark phone
```

Abre las pantallas de `scripts/ui/brand-audit.mjs` y dice qué texto baja de 4,5 a 1 y qué fondo se ha quedado claro. El texto sobre una foto se mira en la captura.

## Lo que se queda como está

- **Dibujos con colores propios:** los juegos, los regalos, los stickers, Overlap, los teléfonos dibujados de `DeviceFrame`.
- **Siempre oscuro:** cámara, editor de fotos, visor, historias, llamadas, escáner.
- **Siempre claro:** los códigos QR y su marco.
- **El iPhone Duo de la portada y su vídeo** enseñan la app en claro.
- **La wallet privada y el carné** se ven en oscuro sin cambiar sus archivos (`test/unit/design/protected-surfaces.json`): sus colores en código los encuentra `app/theme-dark.css`.
