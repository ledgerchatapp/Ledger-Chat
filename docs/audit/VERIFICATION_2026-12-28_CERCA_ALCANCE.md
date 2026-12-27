# Verificación, 28 de diciembre de 2026: alcance y reconexión de los mensajes cercanos

Rama `claude/cerca-alcance` (#956), encima de `claude/cerca-en-el-chat` (#957). Especificación: `docs/protocol/NEARBY_SPEC.md` §4.
Revisión interna; no sustituye a una externa. **No se ha probado en móviles reales**: ningún metro de alcance de este documento está medido.

## Qué se ha comprobado

| Afirmación | Prueba | Resultado |
|---|---|---|
| Un enlace pasa al modo de largo alcance antes de perder la señal, y vuelve al acercarse | `ReachTest`: alejarse 2 dB por lectura, una pared de golpe, ida y vuelta | Pasa |
| En la frontera no va y viene | `ReachTest`: 600 lecturas con 3 dB de ruido en cada umbral | 4 cambios como mucho |
| Lo que el otro móvil no tiene se pide una vez, también si nunca contesta | `ReachTest`, tres casos | Pasa |
| Un móvil encontrado en dos direcciones es un solo enlace y no se le expulsa | `MeshTest.aPhoneFoundAtTwoAddressesIsOnePhone`: cuatro enlaces en los 16 órdenes posibles | Pasa |

## Qué falta: dos móviles Android en la mano

El iPhone no puede participar: la página no tiene acceso al Bluetooth y la app solo existe en Android.

1. En los dos: activar «Nearby», y entre los dos contactos, con internet.
2. Datos y Wi-Fi apagados, Bluetooth encendido. Un mensaje en cada sentido, a un metro.
3. `adb logcat -s near` en uno: apuntar `long way` (si ese móvil tiene largo alcance), los dBm y cada cambio de `way` (1 normal, 2 rápido, 3 largo).
4. Al aire libre y a la vista, alejarse de 10 en 10 metros con un mensaje en cada parada. Apuntar el último que llega.
5. Lo mismo dentro de casa, contando paredes.
6. Salir de alcance un minuto con un mensaje escrito y volver: apuntar cuánto tarda en llegar.
7. Una hora con la pantalla apagada: apuntar la batería y si los mensajes siguen llegando.

| Medida | Antes (#955) | Ahora |
|---|---|---|
| Alcance a la vista | no verificado | no verificado |
| Alcance en casa | no verificado | no verificado |
| Vuelta tras perder el enlace | no verificado | no verificado |
| Batería en una hora | no verificado | no verificado |
