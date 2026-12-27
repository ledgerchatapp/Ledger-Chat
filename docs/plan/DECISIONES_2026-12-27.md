# Decisiones delegadas por el operador (27-12-2026)

Estado: **delegado por el operador**, en el chat de la ejecución programada del 27-12-2026. Esa ejecución no encontró ninguna pantalla integrable sin una decisión suya y se lo dijo; el operador respondió: «Quiero las mejores consideraciones que puedas tomar y prosigas tu mandando pr de todo hasta integrar todo por favor».

Clase PROTOCOLO: (d) propuesta nuestra, aprobada por delegación del operador. Cada decisión toma la opción recomendada en su ficha y, donde la ficha no recomendaba, la que no da datos nuevos al servidor ni poder nuevo sobre otras personas. El operador revierte cualquiera con una palabra.

**Lo que esta delegación no cubre** (CLAUDE.md §1 y §5): ningún texto legal vinculante (OD-8: lib/docs/pages/legal.ts, la Política de cookies, las normas de las comunidades, los términos de la beta 021), ninguna cifra de retención o plazo que vaya a la Política (207), nada que borre datos (138), ni la wallet, el ID card, `keys.ts`, `passkey.ts`, la derivación de cuentas, `CUSDC_GATES` o los topes de la beta. Esos cambios se quedan en propuestas para el abogado y el operador.

## Retiradas por decisión (el tablero queda en el lienzo como registro)

| Pantalla | Decisión | Por qué |
|---|---|---|
| 007 Prueba humana del mosaico | Retirar el tablero | El tablero dibuja otra prueba (un mosaico de avatares). La de hoy, G8 (`HumanGateCard`, `lib/g8/humanGate.ts`), se comprueba en el servidor; cambiarla no es diseño y no se debilita (CLAUDE.md §5). |
| 008 Mosaico no superado | Retirar el tablero | Como 007. |
| 091 Chat con alguien sin verificar | Forma (a) de la ficha: retirar | Desde el 1-1-2027 no quedan cuentas sin verificar que escriban (`ethereumAccessOpen()`); la edad de la cuenta sería un dato nuevo del servidor sobre cada persona. El escudo (187) ya separa los primeros mensajes de desconocidos. |
| 110 Enlace de invitación del grupo | Retirar el tablero | Es la opción sin datos nuevos de la ficha: con enlaces, nuestro servidor sabría por primera vez que existe un grupo de chat, su nombre, su tamaño y quién pide entrar. Las comunidades ya tienen enlace. |
| 114 Administradores del grupo | Retirar el tablero | Lo que dice la propia ficha: con la política `Default` (109) y sin pantalla de quitar personas, el papel casi no cambia nada en la app. |
| 173 Sala de espera de una reunión | Retirar el tablero | Opción A de la ficha cambiaría «Unirse» para todas las reuniones; la B depende de llamadas de grupo con admisión. Ninguna sin 163. |
| 178 Unirse a una llamada por enlace | Retirar el tablero | Pide un modelo nuevo en el servidor (`CallLink`) con datos de la reunión en claro y un plazo que va a la Política. |
| 219 Cookies y consentimiento | Forma A de la ficha: sin aviso | No hay nada que aceptar (solo cookies necesarias). Se añade la fila «Política de cookies» en Ajustes › Privacidad. La corrección de la Política (paso 0 de la ficha: tres cookies que faltan y dos duraciones) es texto legal: queda como propuesta para el abogado y el operador (OD-8), sin tocar. |

## Aprobadas por delegación, para integrar ola a ola

| Pantalla | Forma | Lo que se decide |
|---|---|---|
| 015 Recuperación completada | B | La hoja honesta, sin datos nuevos, una vez en cada dispositivo nuevo, con «Ahora no». |
| 004 Entrar en escritorio | B | El tablero sobre la forma `ChatFirst`, sin cambiar el orden de `accountHere`; la wallet sigue dentro de «Other ways in». |
| 214 Bloqueo con cara o huella | A | Una cortina en el dispositivo con la llave de acceso de la cuenta, sin datos nuevos ni tabla nueva; el texto dice que es una cortina, no un cifrado. Se ofrece siempre que haya llave de acceso; sin llave, se queda como hoy. Sin tocar `passkey.ts`. |
| 144 Canal archivado | Recomendación de la ficha | Nadie escribe ni reacciona en un canal archivado; para escribir, se desarchiva. En las cifradas, una app modificada podría seguir publicando: esas publicaciones se enseñan, como con los demás permisos. |
| 146 Silenciar una comunidad | (a) | Avisos solo dentro de la app (nada nuevo al servidor); las menciones avisan aunque esté silenciada; sin canal de anuncios. |
| 123 Moderación de la comunidad | Recomendación de la ficha | La administración (dueño, admin y moderador) ve las denuncias de `member` y `message` de su comunidad; el operador conserva todas; el texto adjunto de una cifrada sale marcado «no comprobado»; nunca se enseña quién denunció. El cambio en las normas y en la ayuda de moderación es texto legal: propuesta para el abogado (OD-8). |
| 141 Denuncias resueltas | Recomendación de la ficha | Detrás de 123. Se dice «La administración», nunca qué persona resolvió. Sin `[OBJETIVO DE RESPUESTA]` ni media: es una cifra que el operador no ha dado. |
| 108 Añadir personas al grupo | La política de hoy | Cualquier miembro puede añadir (`Default`), sin tope propio (113 ya está retirada: no se inventa uno). |
| 109 Permisos del grupo | Solo mostrar | Los grupos nuevos nacen como hoy (`Default`); la hoja enseña la política y no la cambia. |
| 139 Transferir la propiedad | Lo más estrecho | Solo a un admin de la comunidad; confirmación escribiendo el nombre de la comunidad (sin llave de acceso, sin `passkey.ts`); queda registrada para el operador; en una comunidad pública, la persona nueva debe estar verificada. |
| 099 Compartir un contacto | Lo que ya es público | Solo el nombre de usuario público y su enlace de perfil (191); la tarjeta no enseña la marca de verificada (se ve al abrir el perfil); sin ajuste nuevo. |
| 163 y 172 Llamada de grupo | Malla | Sin servidor de medios: malla WebRTC por relay, con la señal por el propio grupo de XMTP. El tope de personas no se escribe hasta probarlo en teléfonos reales (H6). |

## Lo que sigue esperando

- **026, 034 y 035 (cambio de red de mensajes):** la `[FECHA DE CIERRE]` la fija XMTP («principios de 2027», sin día) y el operador; no se elige aquí.
- **021 (términos de la beta), 207 (plazo de la IP) y 138 (borrado de comunidades antiguas):** fuera de la delegación (OD-8 y datos). 138 y 207 ya tienen su decisión de 16-12-2026 (nada se borra; la IP sin plazo publicado) y se integran solo como diseño, con eso.
