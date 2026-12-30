# Propuesta para la política de privacidad: avisos con la app cerrada

30-12-2026. Propuesta para el operador y su abogado (OD-8). No cambia ningún texto legal por sí sola. Qué hace la función: `docs/protocol/WAKE_SPEC.md`.

La política ya dice que se guarda la dirección de notificación de cada dispositivo y que el servicio push del navegador la usa. Falta decir que hay **un segundo servicio nuestro**, el relé, y cuánto lo guarda.

| Dónde | Texto propuesto (inglés, el que manda) |
|---|---|
| Datos que se tratan | «Notification address of each device that gets alerts with Ledger Chat closed, with hashes of random codes, and, for a call, when it stops ringing and whether it was picked up. Kept by our relay, apart from your account. Until you turn alerts off, sign out, or 60 days after the device last opened Ledger Chat.» |
| Direcciones IP | «Our relay sees the IP address of the device that asks for an alert to be sent. It uses it to limit abuse, in memory, for one minute.» |

**Que decida el abogado:** si basta con el permiso de notificaciones del navegador como consentimiento. La app no pide nada nuevo: quien ya lo había permitido empieza a recibirlos con la app cerrada, y se apagan en Ajustes › Notificaciones.
