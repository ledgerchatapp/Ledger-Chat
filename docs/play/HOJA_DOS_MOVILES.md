# Una tarde con dos móviles

**45 minutos, dos personas: un iPhone y un Android.** Junta en una sola vez lo que hoy dice «sin probar en un teléfono real» en el motor nuevo, el enlace directo, los grupos y la lista de puertas. Las pruebas más largas y las de Google Play siguen en `HOJA_PARA_EL_TELEFONO.md`; Bluetooth solo existe entre dos Android y tiene la suya en `../audit/VERIFICATION_2026-12-28_CERCA.md`.

> **29 de diciembre de 2026.** El operador dice que la prueba con dos móviles funciona y que la da por buena. Las cifras no están apuntadas aquí todavía, y no consta qué partes se hicieron ni si fue con el motor nuevo (parte 3). Hasta que estén, `docs/audit/MARCADOR.md` no cambia.

Marca cada casilla. Si algo no sale como dice la flecha, apunta el número, haz una captura y sigue.

**Antes, por escrito:** modelo y versión de los dos móviles · wifi o datos de cada uno · fecha.

**Hace falta:** la copia de prueba (`../wire/COPIA_DE_PRUEBA.md`) solo para la parte 3. Sin ella, haz las partes 1, 2 y 4: valen igual.

## 1 · Entrar y hablar, en ledgerchat.org (12 min) · puertas P3 y P9

- [ ] **1.** iPhone, en Safari, sin instalar nada: abre el enlace y crea una cuenta con un cronómetro en marcha. → Segundos hasta el primer mensaje enviado: ____ (meta: 60)
- [ ] **2.** Android, igual, en la app de Google Play o en Chrome. → Segundos: ____
- [ ] **3.** Diez mensajes seguidos en cada sentido. → Llegan los veinte, una vez y en orden. Perdidos: ____ Repetidos: ____
- [ ] **4.** Modo avión en el iPhone, cinco mensajes, quítalo. → Salen solos, una vez cada uno.
- [ ] **5.** Cierra las dos apps a la fuerza y ábrelas. → Está todo.
- [ ] **6.** Activa los avisos en el Android, bloquéalo y escríbele. → Suena. Segundos: ____

## 2 · Lo que guarda el navegador, en el iPhone (3 min ahora, 2 dentro de ocho días) · M-03

- [ ] **7.** Ajustes › Almacenamiento y datos. → Una tarjeta dice si este navegador conservará los chats o si puede borrarlos. ¿Cuál? ____ (necesita el PR «conservar los chats» publicado)
- [ ] **8.** Haz una copia de seguridad desde esa tarjeta y guárdala.
- [ ] **9.** **No abras Ledger Chat en Safari durante ocho días. Usa Safari para lo demás, cada día.** Pon un recordatorio.
- [ ] **10.** Ocho días después, ábrelo. → ¿Sigues dentro? ____ ¿Están los mensajes? ____ Si no, restaura la copia: ¿vuelven? ____

## 3 · El motor nuevo, en la copia de prueba (15 min) · P1, y la decisión del 15 de enero

- [ ] **11.** Entrad los dos en la copia. → Pide una firma más, y se abre el chat.
- [ ] **12.** Veinte mensajes en cada sentido, una foto y una nota de voz. → Llegan todos. Perdidos: ____
- [ ] **13.** Modo avión, tres mensajes, quitarlo. → Salen solos, una vez.
- [ ] **14.** Cerrar a la fuerza y abrir. → Está todo, sin firmar otra vez.
- [ ] **15.** Un grupo con una tercera cuenta en el ordenador, y sacarla del grupo. → Deja de recibir lo nuevo.
- [ ] **16.** Una llamada de voz y otra de vídeo. → Conectan en menos de 10 segundos.
- [ ] **17.** Dejad la copia abierta y escribíos algo cada día hasta el 15 de enero. → Cada día, «llegó todo» o el número de lo que falta.

## 4 · Llamadas y sin internet, en ledgerchat.org (15 min)

- [ ] **18.** Diez llamadas cortas, un móvil con wifi y el otro con datos. → Conectan: ____ de 10
- [ ] **19.** En mitad de una, cambia el iPhone de wifi a datos. → No se corta, o vuelve sola en: ____ s
- [ ] **20.** Llamada de grupo con el ordenador, que comparte su pantalla. → Se ve en los dos móviles.
- [ ] **21.** Los dos en la misma wifi, **sin internet** (desconecta el cable del router): abrid `/direct` y leed los códigos. → Os escribís y os veis.

## Después

Manda los números que fallaron y las capturas. Con eso se rellenan M-02, M-03, M-06, M-07 y M-10 de `../audit/MARCADOR.md` y se cierran P3 y P9. Lo que salga bien vale para dos móviles, no para todos: diez llamadas sin fallos dicen, al 95 %, menos del 30 % de fallos.

---

## Otro día: contra las demás (R-01 y R-02)

Los mismos dos móviles, la misma red y el mismo día para todas: Ledger Chat, Signal, WhatsApp, Telegram, SimpleX y Session.

| Prueba | Cómo | Se apunta |
|---|---|---|
| **Hablar sin dar datos** | Diez altas por app con cuentas nuevas, desde el enlace de descarga hasta que la otra persona ve el primer mensaje | Mediana y peor caso, en segundos, y qué datos pide: teléfono, correo, nombre, contactos |
| **Llegar con mala red** | Cien mensajes por app con 64 kbps y un 20 % de pérdidas, y otros cien con los dos móviles juntos y sin internet | Llegados de 100. Si una app no lo ofrece, se escribe «no lo ofrece», no «0» |
| **Saber menos de ti** | Lo hace el código y la base de datos de Ledger Chat, campo por campo. De las demás, solo lo que ellas publican, con enlace | Campos que guarda el servidor por mensaje, y cuánto tiempo |

**No se publica ninguna comparación** hasta que otra persona haya repetido las medidas. Se publican todas, también las que se pierdan.
