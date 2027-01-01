# El panel del operador, en vivo (1 de enero de 2027)

Pedido por el operador, tras el primer correo real: el panel solo miraba al abrirse. Un ticket nuevo no aparecía hasta recargar.

## Qué cambia

| | Antes | Ahora |
|---|---|---|
| Un ticket, una respuesta, una denuncia o una comunidad por revisar | Al recargar | Solo, al momento |
| Al abrir, para los números de las pestañas | Tres listas enteras | Tres recuentos en una petición (`GET /api/operator/summary`) |
| Con el panel abierto y nada que contar | No miraba | Una conexión, y una mirada cada 5 minutos |
| Sin conexión de avisos | No miraba | Cada 20 segundos, solo con el panel a la vista |
| Dos clics seguidos en «Send answer» | Podían ser dos correos | Uno |
| La respuesta a un correo sin asunto | «Re: (no subject)», otra conversación en Gmail | El mismo asunto que la primera carta |

El aviso es una palabra, `operator`, sin datos, y solo va a las cuentas de `ADMIN_ADDRESSES`. El panel pregunta después por las rutas de siempre, que comprueban quién es. No hay dependencias ni servicios nuevos.

El canal de avisos descartaba los cambios del mismo segundo que el primero, así que el último podía no verse. Ahora el resto de la ráfaga llega junto cuando acaba el segundo. Vale para todos los avisos de la app, no solo para este.

## Pruebas

| Qué | Resultado |
|---|---|
| El panel real en Chromium, con un servidor de avisos hecho para la prueba | Un ticket nuevo en pantalla en unos 40 ms desde el aviso. 40 segundos en reposo, ninguna petición. 390 px sin desbordes |
| `test/unit/operator/live.dom.test.ts` | Lo que se escribe no se pierde, un cambio que no cambia nada no pinta nada, una ráfaga es una petición más, al salir se cierra la conexión |
| `test/unit/operator/tell-operators.test.ts` | Llega al operador y a nadie más; de 50 cambios en medio segundo, dos avisos, y el último no se pierde |

## No verificado

- La conexión a través de la puerta de producción durante horas.
- Un teléfono de verdad.
- Los dos textos nuevos en alemán, ruso y chino, por alguien que los hable.
