# Verificación, 27 de diciembre de 2026: nuestro motor en la app y el historial antiguo

Ramas `claude/wire-f4-app` (#948) y `claude/wire-dos-personas` (#950). Plan: `docs/plan/PROMPT_MOTOR_PROPIO_2026-12-27.md`, fases F4 a F7. Especificación: `docs/protocol/WIRE_SPEC.md`.
Revisión interna; no sustituye a una externa. El interruptor (`NEXT_PUBLIC_WIRE`) está apagado: en producción nada ha cambiado.

## Qué se ha comprobado

| Afirmación | Prueba | Resultado |
|---|---|---|
| Las funciones que usa el chat (enviar, historial, en vivo, bloquear, grupos, salir) funcionan sobre nuestro motor | `test/wire/client.test.ts`, `chat.test.ts`, con el motor y el servicio reales | 12 de 12 |
| Una comunidad cifrada: un miembro deja entrar a otro, un administrador nombrado por el servidor expulsa, y quien sale no lee más | `test/wire/communities.test.ts`, con `lib/communities/mls.ts` tal como está | Pasa |
| Un canal de la red antigua continúa con su nombre de siempre, también para quien llega después y en otro aparato | La misma | Pasa |
| Nuestro lector del historial da lo mismo que el SDK antiguo, mensaje a mensaje | `scripts/wire/old-history.mjs`, con el SDK 5.2.0 real en un navegador | Chrome 159 y WebKit 26.0: idéntico |
| 223 MB y una app cerrada a media escritura | El mismo | 2.568 de 2.568; ningún mensaje perdido en 16 cortes, 7 de ellos a media escritura |
| Los ficheros antiguos no cambian | Huella SHA-256 de todos, antes y después | Iguales |
| El lector de SQLite es correcto y no se cuelga con un fichero roto | `test/unit/wire/old-sqlite.test.ts`: contra SQLite, con cuatro tamaños de página, y 400 ficheros estropeados a propósito | 6 de 6 |
| Un grupo antiguo lo continúa solo su dueño; dos aparatos suyos abren el mismo; quien se fue no vuelve | `engine/crates/wire-app/tests/app.rs` | 8 de 8 |
| Nadie ocupa el sitio de un canal antiguo con un grupo suyo | `test/wire/communities.test.ts`, último tramo | Pasa |
| Dos personas en la app compilada como en producción, con nuestro servidor: entran, hablan, se corta la red, cierran y abren | `scripts/wire/two-people.mjs`, trabajo «Two people in the app», ejecución 52145774736 | 13 de 13 |
| El código de la app en un navegador real, con cortes y varias ventanas | `test/wire/page/run.mjs` | Chromium 143, Firefox 144 y WebKit 26.0 |
| El agente habla con su dueño por nuestra red, y sigue al chat si cambia | `test/wire/agent.test.ts` (7 de 7) y `packages/ledgerchat-agent/test/` | Pasa, con el motor como programa. Con el de WebAssembly lo prueba el trabajo «The agent» |
| 10.000 dispositivos conectados y 200 hablando | `wire-load`, dos núcleos | Mediana de 24 ms, 114 MB |
| El servidor muere con 10.000 dentro | `wire-load hold` | Todos de vuelta en menos de cuatro segundos |
| Un grupo pasa a otro cifrado, y el viejo se para | `engine/crates/wire-spike/tests/library_facts.rs` | Pasa, con la librería |
| Cerrar sesión conserva la llave de los mensajes | `test/unit/connect/device-databases.dom.test.ts` | 24 de 24 |

## Fallos encontrados y corregidos

1. **Cerrar sesión habría borrado la llave de los mensajes** y gastado un dispositivo en cada entrada. No llegó a nadie. #946.
2. **Un chat privado se perdía** si dos personas lo abrían a la vez y el servidor volvía entonces a una copia anterior.
3. **Una invitación se tiraba** sin preguntar si era del grupo que el aparato ya tenía. Quien la tiraba no leía lo escrito hasta volver a entrar.
4. **El dueño de un grupo esperaba un minuto** para dejar entrar a quien acababa de llegar. Ahora reintenta a los 3 y a los 15 segundos.
5. **Un grupo que espera a su dueño decía «Te han quitado del grupo».** Ahora dice la verdad.
6. **El servidor se habría quedado sin memoria** hacia las 3.700 conexiones en la máquina prevista. Guardaba 128 KB por cada una para leer. Ahora caben 10.000 en 96 MB.
7. **La marca de «leído» se perdía** al volver a abrir un chat, con cualquier motor.

## Qué no está verificado

- Un iPhone y un Android reales.
- El servidor en Fly: no está desplegado.
- La carga en la máquina de Fly y por una red de verdad. Lo medido es en un ordenador de dos núcleos.
- Las carteras que son un contrato (ERC-1271): hoy no pueden entrar en nuestra red. Hay que contar cuántas hay y decidir.
- El cambio de cifrado dentro del motor. Solo está ensayado con la librería.

## Volver atrás

Quitar `NEXT_PUBLIC_WIRE` y desplegar. Los ficheros de XMTP siguen en cada navegador, si la persona no los ha borrado, y nuestro servidor web guarda los canales con su nombre de siempre. Lo escrito en nuestra red no pasa a la antigua. Desde el 1 de febrero de 2027 no se puede volver: esa red cierra.
