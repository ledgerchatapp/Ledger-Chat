# Solo quien tiene la cuenta dice qué dispositivos son suyos · 30-dic-2026

Sigue a `VERIFICATION_2026-12-30_DISPOSITIVO_NUEVO.md`. El operador pidió integrar las recomendaciones pendientes. Revisión interna.

## Qué cambia

| Antes | Ahora |
|---|---|
| En un ordenador vinculado, «Yes, it is mine» no pedía nada: bastaba un toque de quien estuviera delante | No pregunta. Pregunta el dispositivo que tiene la cuenta, como ya hacía «New device on your account» |
| La ayuda del dispositivo nuevo mandaba a «tu otro dispositivo» | Dice que no sirve un ordenador vinculado. Cinco idiomas, también en la edición de Google Play |
| Un vínculo que caducaba sin cerrar sesión se quedaba en el navegador. Al entrar después con passkey o wallet, la app seguía como ordenador vinculado, y con la cuenta de antes si era otra (`useSystemAccount`, prioridad 0) | Entrar con una clave propia borra el vínculo |
| Cloudflare cambiaba el correo de contacto por un enlace que solo funciona con JavaScript, también en `/child-safety` y `/account/delete` | La página le pide que no lo toque (`<!--email_off-->`, [documentado por Cloudflare](https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/)). Se comprueba tras cada despliegue (`scripts/ops/smoke.mjs`) |

## Lo que se pierde
Con el móvil perdido y solo un ordenador vinculado, ese ordenador ya no puede responder por el móvil nuevo. Quedan el pasaporte, el documento o dos personas (SAME_PERSON §2).

## Evidencia
- Pruebas nuevas en `test/unit/same-person/answer-with-many-chats.dom.test.ts` y `test/unit/ops/smoke.test.ts`: 5 fallan sobre `6cdd766` y pasan aquí.
- 128 ficheros de las zonas tocadas, 1.011 pruebas: verde. La suite entera y `next build`, en GitHub.

## Sin verificar
- Que Cloudflare respete la nota en esta web: solo se ve en producción.
- Un ordenador vinculado de verdad, y móviles.
