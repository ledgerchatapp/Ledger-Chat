# La carpeta de emergencia

31-12-2026. Los secretos de producción solo están en Railway. Si esa cuenta se pierde, una copia de la base de datos vale mucho menos (`backup.md`). Esta carpeta los guarda fuera, cerrados, y **la abren dos personas de tres**. Una sola no puede.

**Probado** con un Railway inventado, en Linux. **Sin probar:** con el de verdad y en Windows. La hace el operador, porque los valores no deben pasar por ningún chat.

## Hacerla (20 minutos)

En tu ordenador, no en un chat ni en un servidor. Hace falta Node 22 o más nuevo y el código al día.

1. Railway › el proyecto › *Settings* › *Tokens*: crea uno para *production*.
2. Abre una terminal en la carpeta del código. En PowerShell: `$env:RAILWAY_TOKEN = "…"`. En Mac o Linux: `read -rs RAILWAY_TOKEN && export RAILWAY_TOKEN`, y pégalo.
3. Elige un sitio **fuera** del código. En PowerShell:

   ```
   node scripts/soberania/carpeta.mjs cerrar "$HOME\ledger-2027-01"
   ```

   Dentro de una copia del código se niega: un `git add` la publicaría.

4. **Lee lo que dice.** La abre con cada pareja de partes y la compara. Después da los nombres de lo que falta, nunca un valor.
5. Reparte:

| Qué | Dónde |
|---|---|
| `cerrada`, entera | En dos sitios: un USB y otro que no sea Railway ni GitHub. Lleva dentro el programa y las instrucciones. Sin dos partes solo enseña los nombres |
| `parte-1.txt` | Contigo, en papel o en tu gestor de contraseñas |
| `parte-2.txt` | Tu persona de confianza (`continuidad.md`) |
| `parte-3.txt` | Un tercer sitio: caja de seguridad, notaría, otra persona |

6. Borra las tres partes de este ordenador y vacía la papelera. En PowerShell: `Remove-Item "$HOME\ledger-2027-01\parte-*.txt"`, que no pasa por ella. Borra el token en Railway.

**Dos condiciones, o no servirá el día que haga falta.** Tu persona de confianza tiene que poder llegar **sin ti** a una copia de `cerrada` y a la parte 3, y tiene que saber dónde están. Dile dónde. No le digas qué parte tienes tú.

## Si falta algo

| Lo que dice | Qué hacer |
|---|---|
| «No las ha dado» | Búscala en Railway › el servicio › *Variables*. **Si no está,** no pasa nada: esa función está apagada. **Si está con un candado,** está sellada y no la puede leer nadie, tampoco tú. Si no la tienes en otro sitio, cámbiala con `secrets.md` cuando puedas y haz otra carpeta. Las que no se pueden cambiar sin perder algo, míralas primero ahí |
| «Vacías o tapadas» | Si en Railway está vacía, bien. Si tiene algo, es como la sellada |
| «Apuntan a otra que no existe» | Está rota también en producción: arréglala |
| «No se llama production» | El token era de otro entorno. Borra la carpeta y empieza |

## Cada tres meses, y al cambiar un secreto

`node scripts/soberania/carpeta.mjs comprobar <cerrada>`, con un token nuevo, que borras después. Dice qué variables hay nuevas y cuáles ya no están, **sin juntar las partes**. No ve si ha cambiado un valor: cuando cambies uno, haz otra carpeta y destruye la vieja con sus partes.

## Abrirla

No hace falta este código: `cerrada` lleva su programa y un `LEEME.txt` con los pasos y con el formato, por si un día el programa no funciona.

`node carpeta.mjs abrir . <parte> <parte> <carpeta nueva>`

Deja un `.json` y un `.env` por servicio. **El `.json` vale siempre.** En el `.env` no están los pocos valores que cada programa leería a su manera, y lo dice. Bórralo todo al acabar. Para saber qué hay dentro sin abrirla: `mirar <cerrada>`.

## Lo que hay que saber

- Quien junte la carpeta y dos partes tiene **todo**: puede entrar como cualquiera en el servidor. No puede leer los mensajes privados, que no están ahí.
- Si se pierden dos partes, no la abre nadie. No hay otra manera.
- **Lo que no está en Railway no está aquí:** los secretos de GitHub (la firma de la app de Android, que GitHub no vuelve a enseñar), los de fly.io y Cloudflare, el dominio, las cuentas de Apple y Google, y el correo. Van en `continuidad.md`.
