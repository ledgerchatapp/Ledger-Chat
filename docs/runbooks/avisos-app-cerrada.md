# Avisos con la app cerrada: encender, comprobar y apagar

Todo es en Railway, en el servicio **ledger-relay** (el de `relay.ledgerchat.org`). La web no se toca: pregunta al relé cada vez que se abre.

**Encendido el 30-12-2026** (18:48 UTC). Esta guía sirve para comprobarlo y para volver a montarlo.

Al redesplegar el relé, las llamadas nuevas esperan unos segundos. **No lo hagas entre las 18:00 UTC del 31 de diciembre y la comprobación del 1 de enero** (`acceso-1-enero-2027.md`).

## 1. De dónde sale

| Ajuste | Valor |
|---|---|
| Settings › Source › repositorio | `ledgerchatapp/Ledger-Chat`, rama `main` |
| Settings › Source › Root Directory | `relay` |
| Volume | Uno, en `/data` |

Hasta el 30-12-2026 el repositorio era `ledgerchatapp/ledger-relay`, que no tiene la carpeta `relay`: el relé llevaba cinco días sin publicarse (C2-012).

En el disco guarda su clave y a qué teléfonos avisar. Sin disco se perdería en cada despliegue, y por eso se niega a encenderse.

## 2. Dos variables, en `ledger-relay` y no en la web

| Variable | Valor | Para qué |
|---|---|---|
| `RELAY_PUSH` | `1` | Enciende los avisos |
| `RAILWAY_RUN_UID` | `0` | Railway monta el disco a nombre de root; sin esto el relé no puede escribir en él |

No hay que crear ninguna clave: la hace el relé la primera vez y no sale de su disco.

## 3. Comprobarlo

Abre `https://relay.ledgerchat.org/v0/info`:

| Lo que ves | Qué significa |
|---|---|
| `"push":true` y la versión de `relay/package.json` | Encendido y al día |
| `"push":true` y otra versión | El último despliegue falló: míralo en Railway |
| `"pushNeeds":"volume"` | Falta el disco, o su ruta no es `/data` |
| `"pushNeeds":"write permission"` | Falta `RAILWAY_RUN_UID=0` |

Lo mira solo, cada dos horas, `.github/workflows/site-follows-main.yml`. Si algo falla te llega un aviso.

**En cada teléfono:** Ajustes › Notificaciones › «¿Me va a sonar?» › Pruébalo, y bloquéalo. Al volver dice cuánto tardó o dónde se paró.

**Con dos teléfonos:**

1. En los dos, abre Ledger Chat y espera diez segundos. Escribíos un mensaje cada uno: con eso se dan los códigos.
2. Cierra la app del todo en uno (quítala de Recientes) y bloquéalo. Escríbele: suena, y dice quién si en Ajustes › Notificaciones está puesto «Solo el nombre».
3. Llámale y cuelga: deja de sonar en unos dos segundos y queda «Llamada perdida».
4. Llámale otra vez y rechaza sin abrir la app: quien llama lo ve.
5. Llámale y contesta: se abre en esa llamada.
6. Silencia el chat, sal de la app y repite: no debe sonar.

Apunta modelo, versión y segundos en `docs/play/HOJA_PARA_EL_TELEFONO.md`.

**En un iPhone** la web tiene que estar en la pantalla de inicio: Ajustes › Notificaciones › Cómo. Una llamada llega como un aviso con el sonido del sistema, no como una llamada de teléfono.

## 4. Apagarlo

Quita `RELAY_PUSH`. Los teléfonos lo notan al abrir la app y Ajustes deja de prometerlo. Borrar el disco obliga a que cada persona abra la app una vez para volver a recibir avisos.

## 5. Qué mirar

- El registro del relé dice `offers … push` al arrancar, o qué falta.
- `[relay] apple refused a notification: 403` (o `google`, `mozilla`, `windows`): no es culpa de un teléfono, es de nuestra firma o de nuestro ritmo. Sale una vez por minuto y no dice de quién.
- Un solo servidor. Caben 50.000 dispositivos (`RELAY_PUSH_MAX_DEVICES`).
