# PROMPT · Un solo logo, y que nada se vea mal en ninguna pantalla

> Versión 1 · 30-dic-2026 · escrito sobre `main` en `6cdd76665`. Lo que salió: `docs/audit/VERIFICATION_2026-12-30_LOGO_Y_VISIBILIDAD.md`.
> `CLAUDE.md`, `docs/plan/PROTOCOLO_MAESTRO.md` y `docs/design/BRAND.md` mandan sobre este documento.

## De dónde sale

El operador mandó una captura del código QR para entrar desde el ordenador. Tenía dos fallos a la vista: en el centro seguía el mapamundi, que es la marca del nombre anterior, y las esquinas blancas del código asomaban por fuera del marco redondeado. Nadie los había visto porque ninguna prueba mira eso: el nombre del archivo no dice «logo antiguo» y una esquina que asoma no rompe nada.

**Nadie puede prometer que no queda ningún fallo.** Lo que sí se puede exigir: que cada clase de fallo tenga una medida que la encuentre sola, que esa medida se pase por todas las pantallas, y que lo no comprobado esté escrito como no comprobado.

## Para arrancar

Abre Claude Code en la raíz del repositorio, en Linux y en modo automático. Pega un encargo, y el siguiente cuando ese haya terminado.

**Encargo 1 · Buscar y medir**

```text
/goal Lee entero docs/plan/PROMPT_LOGO_Y_VISIBILIDAD_2026-12-30.md y encuentra todo lo que se ve mal en ledgerchat.org, sin arreglar nada todavía.
Empieza por la Parte 3: la marca antigua, buscada en cuatro sitios. Sigue con la Parte 4: compila con el arnés y pasa scripts/ui/visual-audit.mjs, scripts/ui/text-fits.mjs, scripts/ui/large-text.mjs y scripts/ui/brand-audit.mjs por todas las pantallas.
Abre cada captura que un programa señale y decide mirando: fallo o falsa alarma, y por qué.
Escribe la tabla con la pantalla, el ancho, el idioma, la medida exacta y la causa en el código. Agrupa por causa, no por pantalla.
Prohibido: tocar producción, fusionar, cambiar el dibujo del logo, cambiar textos legales.
Se cumple cuando cada pantalla de PAGES está medida en móvil y en ordenador y cada aviso tiene su decisión escrita.
```

**Encargo 2 · Corregir**

```text
/goal Sigue docs/plan/PROMPT_LOGO_Y_VISIBILIDAD_2026-12-30.md con las causas de la tabla, de la que más pantallas toca a la que menos.
Arregla la causa, no la pantalla: si diez marcos fallan por la misma pieza, se cambia la pieza. Usa los colores y medidas de docs/design/BRAND.md; no inventes ninguno.
Cada arreglo lleva su prueba, y la prueba tiene que fallar sin el arreglo: enséñalo.
Un archivo de test/unit/design/protected-surfaces.json solo se toca si el operador ha pedido ese cambio. Dilo en el PR, archivo por archivo.
Al acabar, repite todas las medidas del encargo 1 y compara con las de antes. Abre un PR. No lo fusiones.
Se cumple cuando no queda ninguna causa abierta sin decisión, los códigos se leen con un decodificador de verdad y la CI del PR está en verde.
```

**Encargo 3 · En dispositivos de verdad** (lo hace el operador; Claude acompaña)

```text
/goal Acompáñame con la Parte 7 de docs/plan/PROMPT_LOGO_Y_VISIBILIDAD_2026-12-30.md, paso a paso y de uno en uno. Dime qué tengo que ver en cada paso y apunta lo que te diga, también lo malo.
```

---

## 1. Qué se busca

Que alguien que entra por primera vez vea un solo logo y ninguna pantalla mal terminada: ni esquinas que asoman, ni texto cortado, ni imágenes rotas, ni letras que no se leen.

## 2. Reglas

1. **Hay un solo logo.** El dibujo oficial está en `public/brand/ledger-chat/logo/` y **no se toca**: ni otro color, ni otra forma, ni se vuelve a dibujar. Se usa el archivo que corresponda.
2. **El código QR se tiene que leer.** Oscuro sobre blanco, corrección de errores H, tres módulos de margen y el logo dentro del círculo central. Ningún cambio de diseño vale si el decodificador deja de leerlo a cualquiera de los tamaños.
3. **Lo que se ve y lo que se guarda son lo mismo.** El código en pantalla (`BrandedQr`) y el PNG que se descarga (`drawBrandedQr`) salen de la misma geometría y llevan el mismo logo.
4. **Las marcas de otros se quedan.** Aztec, Ethereum, ZKPassport, Google Play, las wallets y los tokens llevan la suya.
5. **Evidencia o nada.** «Se ve bien» es una captura o una medida.

## 3. La marca antigua, en cuatro sitios

Buscar una palabra no basta. Se mira en los cuatro:

| Dónde | Cómo |
|---|---|
| El código | `git grep -niE "worldmap\|humanity ?ledger" -- app components lib public android packages scripts` |
| Las imágenes | Una hoja de contactos con **todas** las de `public`, `assets`, `docs/readme`, `android` y `packages`, y mirarla. Un mapamundi puede llamarse `mark-96.webp` |
| Los vídeos | Un fotograma de cada trozo, no solo el primero |
| Lo que se genera | Tarjetas para redes, correos, PNG que se guardan, avisos del móvil, iconos de la app instalada |

Lo que no se ve y no se puede cambiar sin romper algo se deja, y se dice: los nombres de las bases de datos del dispositivo (`HumanityLedgerChatDB`) y el dominio de firma de `lib/aztec/keys` y `lib/aztec/wallet/keys.ts`. Cambiarlos dejaría a personas sin sus mensajes o sin su cuenta.

## 4. Las clases de fallo y quién las encuentra

| Clase | Medida |
|---|---|
| **Una esquina asoma** por fuera de un marco redondeado. Un hijo de esquinas rectas a una distancia `d` de un marco de radio `r` asoma si `d < 0,293 · r` | `visual-audit.mjs`, `corner` |
| **Una imagen que no carga**, o un archivo que no es la imagen que dice ser | `visual-audit.mjs`, `image` |
| **La marca antigua**, pedida por el navegador desde donde sea | `visual-audit.mjs`, `retired` |
| **Texto cortado** dentro de su caja sin puntos suspensivos | `visual-audit.mjs`, `cut` |
| **Un texto encima de otro** | `visual-audit.mjs`, `overlap` |
| **Texto que se sale de la pantalla**, en cinco idiomas y ocho anchos | `text-fits.mjs` |
| **Letra grande y móvil tumbado** | `large-text.mjs` |
| **Letras que no se leen** sobre su fondo, colores y tipos que no son de la marca | `brand-audit.mjs` |
| **El código QR no se lee** | `scripts/qr/check-branded-qr.py` y el decodificador sobre las capturas |

Se miden las pantallas públicas y las del arnés (`/chat?e2e=…`), en móvil (390) y en ordenador (1440). El código QR se mira en **todos** sus marcos: `/chat?e2e=brand&scene=qr` los pone juntos, y `connect-qr` pulsa «Usa tu móvil» en `/connect`.

## 5. Cómo se arregla

1. Primero la pieza que se repite. Si el código QR trae sus propias esquinas redondeadas, ningún marco de hoy ni de mañana lo puede enseñar mal.
2. Después los marcos que aun así queden raros.
3. Los archivos antiguos se borran, para que nadie los vuelva a usar, y su dirección lleva al logo actual: puede haber pestañas abiertas o páginas de fuera que la pidan.
4. Por cada clase de fallo, una prueba que impida que vuelva.

## 6. Cuándo está hecho

- Las medidas de la Parte 4, antes y después, en la misma tabla.
- Cada QR de cada marco, leído por un decodificador a tamaño real, al 40 % y al 22 %, y el PNG que se guarda también.
- `npm run check:brand`, `check:patterns`, `check:copy`, tipos y pruebas: ningún fallo nuevo respecto a `main` en la misma máquina.
- Cada defecto arreglado, puesto otra vez a propósito, hace fallar alguna prueba.
- El informe dice qué no se ha comprobado.

## 7. Lo que necesita al operador

| Paso | Qué se tiene que ver |
|---|---|
| Un iPhone y un Android leen el código de entrar, a un brazo de distancia | La app se abre y pide confirmar |
| Guardar la imagen del código desde Ajustes y mandársela a otro móvil | El logo actual en el centro, y se lee |
| La app instalada, abierta después de publicar | El icono y el código con el logo actual, sin borrar nada a mano |
| Imprimir `/brief` | El código impreso se lee |
