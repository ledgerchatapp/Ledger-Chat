# Verificación, 30 de diciembre de 2026: la app de Android y sus avisos

Pedida por el operador. Revisión interna; no sustituye a una externa. Sin transacciones, sin tocar producción, claves de cuentas ni textos legales. #1031 (fusionado) y `claude/android-remate`, con lo que faltaba: la pantalla de Cerca, el aviso vacío y este documento.

## Fallos encontrados y arreglados

| Fallo | Causa | Cómo se ha comprobado |
|---|---|---|
| En Android, un mensaje de un chat que no estaba abierto no avisaba. Su línea no subía ni sumaba «no leído» en ese momento | `new Notification()` lanza un error en Chrome para Android, y estaba en mitad del bucle que atiende los mensajes (`LedgerChatV2.tsx`) | Chrome 159 con `--disable-blink-features=NotificationConstructor`, que es como se porta en Android: antes, `TypeError`; ahora, tres mensajes de dos chats dan dos avisos, uno por chat. `test/unit/push/local-alert.test.ts` |
| Con el chat abierto y la app detrás, quien había permitido los avisos sin activarlos en Ajustes no recibía ninguno | Solo se pedía el aviso por el servidor, que no tenía a dónde mandarlo | El mismo archivo |
| Tocar un aviso traía la app, no el chat | El service worker mandaba `NAVIGATE_CHAT` y nadie lo escuchaba | El mismo archivo |
| El icono del aviso era un cuadrado blanco | Era el favicon, opaco en un 93 %. Android dibuja solo la silueta | `public/badge-96.png`, sacado de `android/branding/monochrome-512.png` |
| El aviso a un teléfono dormido iba con prioridad normal | `/api/push/send` no decía `urgency` | El mismo archivo |
| El aviso de «confirma el nuevo dispositivo» tampoco salía en Android | La misma causa que el primero, callada por un `try` | `DeviceKeyApprover.tsx` ya no crea avisos desde la página |
| Un aviso vacío del relé no enseñaba nada, y Chrome pone entonces uno suyo | `push` volvía sin hacer nada | El mismo archivo |
| Al girar el teléfono con la pregunta «sin este permiso» puesta, la ventana nueva no preguntaba nada: transparente y encima de todo | `NearActivity` guardaba que se había dicho que sí, y no qué estaba enseñando | `NearActivityTest` con Robolectric (Android 11 y 14): en rojo con el código de antes (GitHub, 52784366556) |
| Cerrar el servicio de Cerca justo cuando la página pedía mandar algo podía cerrar la app | El hilo de los sellos se paraba antes que el que lo usa | Leído, no reproducido |

## Mejoras

- Los avisos de un chat se quitan al leerlo.
- Nada de la app pasa a otro teléfono al cambiar de móvil (`data_extraction_rules.xml`). Desde Android 12, `allowBackup="false"` ya no cubre ese caso.
- Icono con los colores del teléfono, para quien los usa.

## Encontrado y sin arreglar: hace falta una decisión

**Con la app cerrada no llega ningún aviso, salvo que la misma cuenta esté abierta en otro dispositivo, detrás, y en ese chat.** El aviso lo pide la página de quien recibe. Ajustes › Notificaciones dice «Los avisos llegan aunque Ledger Chat esté cerrado» (`lib/push/pushStatus.ts`), y no es verdad para quien solo tiene el teléfono. Hay un camino que no le cuenta al servidor quién escribe a quién, con las fichas del relé: `docs/plan/PROMPT_ANDROID_2026-12-30.md`, F1. Las casillas 9 y 15 de `docs/play/HOJA_PARA_EL_TELEFONO.md` fallarán hasta entonces.

## Mirado y dejado como está

- `LaunchUrls`: otra app solo puede abrir páginas nuestras, y siempre en la edición sin dinero.
- Permisos: los de avisos y Bluetooth, y ubicación solo hasta Android 11.
- `assetlinks.json` de producción nombra la app, con tres huellas.
- El cierre del 31 de diciembre no quita el chat a nadie en la app, según `docs/runbooks/acceso-1-enero-2027.md`.
- R8 comprime sin optimizar. No es obligatorio para este tamaño, y no se cambia sin un teléfono donde probarlo.

## Sin verificar

- **Nada se ha probado en un teléfono.** Tampoco cómo dibuja Chrome estos avisos dentro de la app instalada, ni si una de las tres huellas de `assetlinks.json` es la de Google Play.
- Qué versión hay en Google Play. En el flujo de GitHub solo se ha firmado la 1.0, el 25 de diciembre: lo que cambia en `android/` desde entonces necesita firmarse y subirse. Los avisos no: van en la web.
- Velocidad, memoria y batería, y la comparación con otras apps: `PROMPT_ANDROID_2026-12-30.md`, F6, F7 y parte 6.
