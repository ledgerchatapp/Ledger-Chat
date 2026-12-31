# Verificación, 31 de diciembre de 2026: la carpeta de emergencia

Fila B7-03 del prompt 2 de soberanía. Revisión interna. Cómo se usa: `docs/runbooks/carpeta-de-emergencia.md`.

## Qué hace

`scripts/soberania/carpeta.mjs` lee las variables de producción en Railway, las cierra en un archivo (AES-256-GCM, con una clave hecha para él) y parte la clave en tres: dos cualesquiera la abren y una sola no dice nada de ella. No enseña ningún valor.

## Comprobado

| Qué | Cómo |
|---|---|
| Se cierra, se mira, se comprueba y se abre, contra un Railway inventado | `npx vitest run test/unit/soberania/carpeta.test.ts`: 19 pruebas |
| Quitar cualquiera de quince protecciones pone alguna en rojo | Una a una, a mano: 15 de 15 |
| Se abre sin el programa, solo con lo que dice su `LEEME.txt` y con otra biblioteca (WebCrypto) | En la misma prueba |
| Un `.env` lo leen igual Node, dotenv y Next.js, o la variable no está en él y lo dice | 16 valores difíciles |
| Una parte copiada a mano en minúsculas, con la letra O por un cero, o guardada por el Bloc de notas en UTF-16 | Se abre. Si hay un error, dice la línea |

## Lo que encontró un revisor que no conocía el razonamiento

La primera versión pasaba sus pruebas y no servía para el día malo. Arreglado, cada cosa con su prueba:

- Una variable sellada, que Railway no entrega a nadie, no se nombraba. Ahora se dice cuáles faltan, y la orden acaba en error.
- «Comparada» miraba lo escrito y no el valor: detrás de una referencia, un secreto cambiado pasaba por igual.
- Los `.env` no se leían bien en Node ni en Next.js cuando el valor llevaba comillas.
- La hoja mandaba dejar la carpeta y sus tres partes dentro de una copia del código público. Ahora el programa se niega, y el aviso de antes de cada commit reconoce una parte.
- Para abrirla hacía falta el repositorio, que ese día puede no estar.
- Una parte eran 117 signos seguidos, imposibles de copiar de un papel.

## No verificado

- **El Railway de verdad,** y cómo contesta exactamente por una variable sellada. La hace el operador.
- Windows: ni el programa ni sus permisos. Allí el archivo abierto lo puede leer cualquiera que entre en el ordenador, y lo dice.
- Que alguien que no la haya escrito la abra solo con la hoja (B7-06).
