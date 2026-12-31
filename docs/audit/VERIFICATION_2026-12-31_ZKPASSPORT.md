# ZKPassport: caído medio día, y nadie lo vio · 31-dic-2026

Revisión interna. Filas ZK-01, ZK-02, ZK-04, ZK-05 y ZK-07 de `PROMPT_2_UNIFICADO.md`. El arreglo va en #1069; esto es lo que hace falta para que no se repita.

## Qué pasó

`/status` contó 645 comprobaciones bien y ninguna mal el día 30, y 35 bien y 237 mal el 31. Entró con #1049 (02:52 UTC), que no tocaba nada de ZKPassport: hizo que `/nearby` llegara a `import('@zkpassport/sdk')`. En el servidor eso es un `import()` de una versión que Node no sabe cargar; Next.js ejecuta todos los módulos de cada página al arrancar y se calla lo que falla; y lo que quedó a medias rompió el verificador de ese proceso, también después de reiniciar. Pasa igual en Node 22.19.0, 22.23.5 y 22.24.0.

## Por qué nadie se enteró, y qué cambia

| Quién tenía que verlo | Antes | Ahora |
|---|---|---|
| La CI | Construía la app y no la arrancaba | `scripts/ops/starts.mjs`: la arranca y espera a que el verificador cargue. Además carga, una por una, cada librería que el servidor deja a Node |
| La prueba tras cada despliegue | No preguntaba | `scripts/ops/smoke.mjs` pregunta hasta que `/status` conteste, dos minutos como mucho |
| `/api/health` | `"ok":true,"degraded":[]` | Dice `zkpassport`. Sigue contestando 200, para que Railway no reinicie un servidor que funciona; con `?strict=1`, 503 |
| La alarma del operador | Miraba cuatro partes | Cinco: «Nadie puede verificarse con ZKPassport» |
| Quien intentaba verificarse | «Start again; if it happens again, send us the detail below», y repetir no servía | Que es cosa nuestra, que su documento está bien y dónde ver cuándo vuelve. En cinco idiomas |

## Comprobado

| Qué | Resultado |
|---|---|
| `starts.mjs` sobre la app compilada con #1069 | Bien: 6 librerías y el verificador |
| Lo mismo, devolviendo la línea compilada del 31 de diciembre | Falla dos veces: por la librería y por el verificador |
| #1069 compilado y arrancado en limpio | «Verifier ready» en 5 de 5 |
| La prueba de #1069 sin su arreglo | Falla con el texto de producción |
| Pruebas de `ops`, `personhood`, `status`, `connect` e `i18n` | 553 de 553 |

## Sin comprobar

- **Una verificación con un documento real.** Que el verificador cargue no demuestra que verifique.
- Que el aviso llegue al teléfono del operador: es B5-04, que sigue abierta.
- Los textos en alemán, ruso y chino no los ha leído un nativo.
- ZK-06, el verificador en un hilo aparte, no está hecho. Se probó a mano que ahí carga aunque el proceso principal esté roto.
