# Encender los avisos con la app cerrada

Diez minutos, en Railway, en el servicio **ledger-relay** (el de `relay.ledgerchat.org`). La web no se toca: pregunta al relé cada vez que se abre y se enciende sola.

**No lo hagas entre las 18:00 UTC del 31 de diciembre y la comprobación del 1 de enero** (`acceso-1-enero-2027.md`). Al redesplegar el relé, las llamadas nuevas esperan unos segundos.

## 1. Un disco

En el proyecto, clic derecho sobre el fondo (o **⌘K**) → crear un **Volume** → elige el servicio **ledger-relay** → ruta `/data` ([Railway](https://docs.railway.com/volumes)).

Ahí guarda su clave y a qué teléfonos avisar. Sin disco se perdería en cada despliegue, y por eso se niega a encenderse.

## 2. Dos variables

| Variable | Valor | Para qué |
|---|---|---|
| `RELAY_PUSH` | `1` | Enciende los avisos |
| `RAILWAY_RUN_UID` | `0` | Railway monta el disco a nombre de root; sin esto el relé no puede escribir en él |

No hay que crear ninguna clave: la hace el relé la primera vez y no sale de su disco. `RELAY_ACCESS_TOKENS` se queda como está.

## 3. Comprobarlo

Abre `https://relay.ledgerchat.org/v0/info`:

| Lo que ves | Qué significa |
|---|---|
| `"version":"0.3.0"` y `"push":true` | Encendido |
| `"pushNeeds":"volume"` | Falta el disco, o su ruta no es `/data` |
| `"pushNeeds":"write permission"` | Falta `RAILWAY_RUN_UID=0` |
| `"version":"0.2.0"` | Aún no se ha desplegado la versión nueva |

Después, con dos teléfonos:

1. En los dos, abre Ledger Chat y espera diez segundos. En Ajustes › Notificaciones, «Este dispositivo» debe decir que los avisos llegan aunque esté cerrado.
2. Escribíos un mensaje cada uno. Con eso se dan los códigos.
3. Cierra la app del todo en uno (quítala de Recientes) y bloquéalo. Escríbele desde el otro: «Nuevo mensaje».
4. Llámale: «Llamada entrante». Al tocarla, la llamada sigue sonando dentro.
5. Silencia el chat, sal de la app y repite: no debe sonar.

Apunta modelo, versión de Android y segundos en `docs/play/HOJA_PARA_EL_TELEFONO.md`, casillas 9, 10 y 15.

## 4. Apagarlo

Quita `RELAY_PUSH`. Los teléfonos lo notan al abrir la app y Ajustes deja de prometerlo. Borrar el disco obliga a que cada persona abra la app una vez para volver a recibir avisos.

## 5. Qué mirar

- El registro del relé dice `offers … push` al arrancar, o qué falta.
- Un solo servidor. Caben 50.000 dispositivos (`RELAY_PUSH_MAX_DEVICES`).
