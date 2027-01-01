# El motor, listo para Railway, y la app que no se fía del servidor (1 de enero de 2027)

Pedido por el operador: dejar de depender de XMTP, sin salir de Railway y con la mínima memoria. Plan: `docs/plan/soberania/PROMPT_3_MOTOR_EN_RAILWAY.md`. Revisión interna. **No se ha desplegado nada, ni se ha tocado producción.**

## Qué cambia

- **El servidor de mensajes** (Ledger-Chat-Wire #3). Se puede levantar en Railway siguiendo su guía. Cada conexión quieta cuesta 4,0 KB y no 9,8. Con 9.500 dentro, 38 MB y no 94; cuando se van, quedan 10 y no 94.
- **El registro de cuentas, en la app (W3).** La llave pública va en la construcción (`NEXT_PUBLIC_WIRE_LOG_KEY`) y el motor la recibe antes que nada. Con ella, nadie entra en un chat hasta que el servidor demuestra qué dispositivos tiene. El agente del ordenador hace lo mismo.
- **Sin la llave no hay versión.** Con el motor encendido, una construcción para ledgerchat.org se para si falta la llave o está a medias (`scripts/wire-log-key.js`). Una copia de prueba o un servidor propio pueden ir sin ella.
- **La persona se entera** (`components/chat/DeviceLogBanner.tsx`), con tres avisos distintos: el servidor firmó dos listas incompatibles, no ha demostrado algo, o ha empezado de nuevo. El primero vuelve a salir al abrir y deja copiar la prueba.

Con `NEXT_PUBLIC_WIRE` apagado, que es como está ledgerchat.org, nada de esto se nota.

## Lo que se encontró

| Hallazgo | Dónde | Estado |
|---|---|---|
| Detrás de un pooler, el servidor de mensajes aceptaba mensajes y no avisaba a nadie, sin un error. Solo lo reconocía por el nombre, en minúsculas | Ledger-Chat-Wire | Arreglado, con su prueba. Nadie usaba ese servidor |
| **El despliegue sin cortes de la app no ha funcionado nunca.** `railway.toml` pide 30 segundos de solape y 30 para terminar. En los registros de cinco días (11, 12, 13 y 31 de diciembre y 1 de enero), la versión vieja recibe la orden de parar entre 3 y 25 segundos después de arrancar la nueva, salvo una vez a los 42. Del 3 de diciembre al 1 de enero hay 654 paradas y ni un «Stopped.», que es lo que se escribe al acabar bien | Railway | **Lo arregla el operador** con dos variables: `RAILWAY_DEPLOYMENT_OVERLAP_SECONDS=30` y `RAILWAY_DEPLOYMENT_DRAINING_SECONDS=30` |
| Railway dejó de leer los `railway.toml` el 1 de enero de 2027 | Su documentación | Afecta a `railway.toml`, `relay/railway.toml` y `railway.purge.toml`. La app tiene ya en su panel el arranque y la comprobación. Falta mirar el relay, que en su panel no tiene comprobación de salud |

## Pruebas

| Qué | Resultado |
|---|---|
| `test/wire/log.test.ts`, con el motor y el servicio de verdad: dos personas con la llave buena, una con la de otro registro, un servidor sin registro, uno que retira lo que había enseñado, uno restaurado y una llave que no lo es | 10 de 10, seis veces seguidas |
| El mismo servidor mentiroso, sin la llave | No se nota: es el control |
| `test/wire` entero | Pasa |
| `test/unit/wire/log-key.test.ts` y las de agentes, idiomas, operaciones, documentos, soberanía y copia de prueba | Pasan, menos dos de `token.test.ts` que en esa máquina tampoco pasan en `main`: no se puede generar el cliente de Prisma |
| «Two people in the app», en GitHub: la app construida como en producción, con el motor y el registro encendidos | 23 de 23: se escriben, se corta la red, se cierra y se abre, y el chat secreto |
| La app en la página, con el registro encendido, en Chromium, Firefox y el motor de Safari | Pasa |
| El servidor: 16 ataques, un servidor que muere y otro que se cierra a mitad, el pooler y la memoria | Aguantan. Detalle en Ledger-Chat-Wire #3 |

## Sin verificar

- Nada de esto en Railway de verdad. La CI del motor levanta la imagen con las variables de la guía.
- Los avisos nuevos en un móvil, y los textos en alemán, ruso y chino leídos por alguien nativo.
- Por qué Railway no hacía caso al solape de `railway.toml`. Lo que se ve es que no lo hacía. Que falte «Stopped.» podría deberse también a que Railway deje de recoger el registro antes; los segundos entre una versión y otra no dependen de eso.
