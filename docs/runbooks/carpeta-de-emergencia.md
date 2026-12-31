# La carpeta de emergencia

31-12-2026. Los secretos de producción solo están en Railway. Si esa cuenta se pierde, una copia de la base de datos vale mucho menos (`backup.md`). Esta carpeta los guarda fuera, cerrados, y **la abren dos personas de tres**. Una sola no puede.

**Probado** con un Railway inventado. **Sin probar:** con el de verdad. Lo hace el operador, porque los valores no deben pasar por ningún chat.

## Hacerla (15 minutos)

En tu ordenador, no en un chat ni en un servidor:

1. Railway › el proyecto › *Settings* › *Tokens*: crea uno para *production*.
2. En la carpeta del repositorio, con la última versión. En PowerShell: `$env:RAILWAY_TOKEN = "…"`. En Mac o Linux: `export RAILWAY_TOKEN=…`.
3. `node scripts/soberania/carpeta.mjs cerrar ledger-2027-01.json`

Salen cuatro ficheros. El programa abre la carpeta con cada pareja de partes y la compara antes de decir que está bien. No enseña ningún valor.

4. Reparte:

| Qué | Dónde |
|---|---|
| `ledger-2027-01.json` | En dos sitios: un USB y otro que no sea Railway ni GitHub. Sin las partes no dice nada |
| Parte 1 | Contigo, en papel o en tu gestor de contraseñas |
| Parte 2 | Tu persona de confianza (`continuidad.md`) |
| Parte 3 | Un tercer sitio: caja de seguridad, notaría, otra persona |

5. Borra las tres partes de este ordenador y el token en Railway.

## Cada tres meses, y al cambiar un secreto

`node scripts/soberania/carpeta.mjs comprobar <fichero> <parte> <parte>`, con el token puesto. Dice qué nombres han cambiado desde entonces. Si hay alguno, haz una nueva y destruye la vieja con sus partes.

## Abrirla

`node scripts/soberania/carpeta.mjs abrir <fichero> <parte> <parte> <carpeta nueva>`

Deja un `.env` por servicio. Bórralos al acabar. Para saber qué hay dentro sin abrirla: `mirar <fichero>`.

## Lo que hay que saber

- Quien junte el fichero y dos partes tiene **todo**: puede entrar como cualquiera en el servidor. No puede leer los mensajes privados, que no están ahí.
- Si se pierden dos partes, no la abre nadie. No hay otra manera.
- Lo que no está en Railway no está en la carpeta: el dominio, las cuentas de Apple y Google, el correo. Eso va en `continuidad.md`.
