# PROMPT · Privacidad total: que Ledger Chat sepa cada vez menos

> Versión 1 · 30-dic-2026 · escrito sobre `main` en `404c528`.
> `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md` mandan sobre este documento.
> No repite `PROMPT_MOTOR_PROPIO_2026-12-27.md` ni `PROMPT_LLAMADAS_V2_2026-12-26.md`: los usa y dice qué les falta.
> Un fallo crítico o alto sin arreglar no se escribe aquí, porque el repositorio es público. Se cuenta al operador en el chat.

**Para arrancar, pega esto en Claude Code:**

```text
/goal Eres quien reduce lo que Ledger Chat sabe de la gente. Lee entero docs/plan/PROMPT_PRIVACIDAD_TOTAL_2026-12-30.md y trabaja en la primera tarea sin cerrar de la fase abierta.
Permisos: ramas claude/priv-*, subirlas cuando estén terminadas y abrir PR. No fusiones, no despliegues, ninguna transacción con valor, no toques keys.ts, passkey.ts, la derivación de cuentas, CUSDC_GATES ni lib/docs/pages/legal.ts.
No se negocia: primero la prueba que falla; ningún texto promete más de lo que hace el código; cada PR dice qué número del marcador (Parte 2) baja y con qué orden se mide.
No me esperes entre tareas. Al cerrar, en diez líneas: qué número ha bajado, con qué prueba, qué no está comprobado y qué necesitas de mí.
```

## Índice

0. Lo que nadie puede prometer
1. De dónde se parte: las 20 ideas, contra el código
2. El marcador
3. Las fugas que no estaban en la lista
4. Decisiones de diseño
5. Fases y tareas
6. Ataques que hay que intentar
7. Lo que decide el operador
8. Lo que no se hace
9. Reparto y calendario

---

## 0. Lo que nadie puede prometer

| Se pide | Por qué no se puede escribir | Lo que sí se entrega |
|---|---|---|
| Ocultar todos los metadatos | Quien vigila toda la red ve cuándo se conecta cada móvil. Solo lo evita un móvil que está siempre, y una app cerrada no puede | Cuánto acierta un atacante, medido, antes y después de cada cambio |
| Negar que una conversación existió | MLS firma cada mensaje con la clave del dispositivo, y la cuenta firma esa clave. Hoy es lo contrario de negable | Una propuesta (4.8) para que la firma deje de probar nada pasado un tiempo |
| Conjuntos de anonimato enormes | Los hace la gente que usa la red, no el código | Decir cuánta gente hay de verdad en cada uno, y avisar cuando un pago destaca |
| Revocar lo que ya se enseñó | Quien lo vio puede haberlo copiado | Pruebas que solo convencen a quien van dirigidas, para un fin y con fecha |
| Llamadas por una mixnet | Cada salto añade espera a propósito. Una conversación hablada no la admite | Relay propio, sin el nombre de nadie en la señal |
| Superar a Aztec | Es la capa de debajo | Tapar lo que Aztec deja fuera: quién habla con quién, cuándo y desde dónde |

---

## 1. De dónde se parte: las 20 ideas, contra el código

**Hecho** = está en `main` y encendido. **Escrito** = está en el repositorio, apagado. **Parte** = falta algo que se dice.

| # | Idea | Hoy | Dónde se ve | Qué se hace | Fase |
|---|---|---|---|---|---|
| 1 | Ocultar metadatos de mensajes | **Parte.** El contenido, sí. Quién comparte chat y cuándo escribe, no | `docs/protocol/WIRE_SPEC.md` §8 | Primero, que el servidor deje de oír lo que no necesita. Después, Wire 2 | P1, P2, P6 |
| 2 | Mixnet | **No hay** | | Modo reforzado, solo texto, nunca obligatoria | P5 |
| 3 | Tráfico de relleno | **Escrito a medias.** Siete tamaños, sin tráfico falso | `engine/crates/wire-core/src/content.rs` | Envíos al azar con la app abierta, en modo reforzado | P5 |
| 4 | Comisiones privadas siempre | **Escrito**, apagado | `docs/PRIVATE_FEES.md` | Dos pagos de prueba del operador, y encender | P3 |
| 5 | Conjuntos de anonimato grandes | **No se mide** | | Contarlos y avisar | P3 |
| 6 | Descubrir contactos sin revelarlos | **Parte.** No se pide la agenda. El servidor guarda la lista de contactos | tabla `ChatContact` | Sacarla del servidor | P2 |
| 7 | Grupos con miembros ocultos | **No.** El servidor comprueba las reglas y necesita verlos | `WIRE_SPEC.md` §6 y §8 | Wire 2, primero en chats de dos | P6 |
| 8 | Negabilidad | **No**, y MLS la dificulta | §0 de este documento | Investigación, con decisión del operador | P7 |
| 9 | Rotar identidades | **Parte.** Receptores de Ethereum escritos, sin desplegar | `docs/RECEIVER_ADDRESSES.md` | Identificadores al azar por sesión donde hoy hay uno fijo | P1 |
| 10 | Copia local cifrada | **Escrito.** La de XMTP va en claro; la del motor propio, cifrada | `docs/security/XMTP_DB_KEY.md`, `WIRE_SPEC.md` §11 | Llega con el paso al motor. Falta buscar lo que quede fuera | P4 |
| 11 | Sin conexión | **Parte.** Cola de salida, Nearby y Direct | `docs/protocol/NEARBY_SPEC.md`, `DIRECT_SPEC.md` | Carta que viaja de móvil en móvil | P7 |
| 12 | Llamadas sin fuga de IP | **Hecho** entre personas: relay por defecto. Falta la señal | `webrtc_ip_masking`, `lib/calls/group-call.ts` | Señal propia y sin nombre | P1 |
| 13 | Unir chat y dirección de Aztec | **Hecho** (G7) | `lib/aztec/peer-binding.ts` | Probarlo con el motor propio (ataque W17) | P4 |
| 14 | Enseñar solo lo que se quiera | **Parte** | `lib/privacy/disclosure.ts`, ADR 006 | Pruebas para un destinatario, un fin y una fecha | P7 |
| 15 | Que no se unan mensaje y pago por la hora | **No.** El aviso del pago sale en el mismo instante que la transacción | `components/chat/ZkMoneyModal.tsx` | Separarlos con una espera al azar | P3 |
| 16 | Poscuántico por defecto | **Escrito** en todos los grupos del motor propio. Las firmas, no | `WIRE_SPEC.md` §1 | Encender con el paso. Firmas cuando el estándar cierre | P4 |
| 17 | Sin terceros | **Parte** | Parte 3 | Una lista, con un interruptor para cada uno | P1, P4 |
| 18 | Modelo de amenaza | **Escrito y atrasado** (21 de noviembre) | `docs/security/THREAT_MODEL.md` | Reescribirlo por atacante, con el dato y su prueba | P1 |
| 19 | Modo paranoia | **Hecha la primera mitad** (con este documento) | `lib/privacy/maximum.ts` | La segunda: modo reforzado | P5 |
| 20 | Auditorías públicas y formales | **No hay ninguna** | `deployments/aztec-mainnet.json`: `"audit": null` | Contratarla, y un modelo formal del protocolo | P4, P7 |

### Lo que ya entra con este documento

1. **El servidor deja de oír qué chat tienes abierto.** La app preguntaba «¿está en línea esta persona?», con su dirección, al abrir un chat y cada 25 segundos: unas 137 veces por hora con un chat abierto. Ahora pregunta por todos los contactos con las mismas palabras, haya un chat abierto o no, y busca a la persona en el dispositivo. Abrir un chat no envía nada, y la línea «En línea» sale al instante.
2. **«Nadie» significa nadie.** Quien ocultaba su última conexión seguía diciéndosela al servidor, que la guardaba 30 días. Ahora la app lo dice una vez, el servidor borra lo que tenía, y silencio.
3. **Máxima privacidad**, en Ajustes › Privacidad: diez cosas de un toque, con lo que cuesta cada una y la vuelta atrás.
4. **Tres ajustes que nadie podía abrir:** quién ve tu foto, quién ve tu información y quién te añade a grupos. El servidor los obedecía y su pantalla existía; ninguna fila llevaba a ella.

---

## 2. El marcador

«Años luz» no se mide. Esto sí. Cada PR de este documento baja un número o no se abre.

| | Qué se cuenta | Antes | Hoy | 1 de febrero | Verano de 2027 | Cómo |
|---|---|---:|---:|---:|---:|---|
| **M1** | Cosas que nuestro servidor puede leer | 13 | 13 | 13 | **7** | Filas de `SERVER_CAN_READ` en `lib/privacy/server-sees.ts` |
| **M2** | Veces por hora que la presencia nombra a otra persona, con un chat abierto | 137 | **0** | 0 | 0 | `test/unit/chat/presence-unnamed.dom.test.ts` |
| **M3** | Otras peticiones que nombran a alguien, en una hora de uso normal | sin medir | sin medir | medido | la mitad | Tarea P1.1 |
| **M4** | Empresas ajenas que oyen algo al abrir el chat | sin medir | sin medir | medido | solo Apple y Google | Tarea P1.1 |
| **M5** | Una frase escrita en un chat, buscada en los ficheros del navegador | aparece | aparece | **no aparece** | no aparece | `scripts/xmtp/local-db-encryption.mjs`, ampliado |
| **M6** | Pagos cuya comisión no nombra a la cuenta | 0 % | 0 % | 100 % | 100 % | El pagador de cada hash, en AztecScan |
| **M7** | Parejas que se descubren solo por las horas, en 14 días | 100 % | 100 % | 100 % | medido en móviles | `scripts/blind/presence.c`. **Simulado**; el diseño baja a 1,4 % sobre un suelo de 0,8 % |
| **M8** | Ataques de los 22 que aguanta el motor | 16 | 16 | **22** | 22 | `docs/wire/ATAQUES.md` |
| **M9** | Auditorías externas publicadas | 0 | 0 | 0 | 1 | Informe firmado en el repositorio |

**Regla:** M1 no sube nunca. Quien añada una fila a `SERVER_CAN_READ` quita otra o trae el sí del operador. La tarea P1.2 lo convierte en un test.

---

## 3. Las fugas que no estaban en la lista

Salen de leer el código. Pesan más que varias de las veinte, y casi todas son más baratas.

| Fuga | Quién se entera | Fase |
|---|---|---|
| La presencia nombraba a la persona del chat abierto | Nuestro servidor | **Cerrada** |
| El identificador de llamadas sale de la dirección de la cuenta y es siempre el mismo (`derivePeerId`). Sin relay propio, la señal pasa por la nube pública de PeerJS | PeerJS o nuestro relay | P1 |
| La lista de contactos está en una tabla nuestra | Nuestro servidor | P2 |
| Las historias no van cifradas de extremo a extremo: la clave de la foto está en su ficha | Nuestro servidor | P2 |
| Buscar un nombre de usuario dice quién busca a quién | Nuestro servidor | P2 |
| Abrir la información de alguien pide su perfil y las comunidades en común por su dirección | Nuestro servidor | P2 |
| La vista previa de un enlace la pide también quien lo recibe | Nuestro servidor y esa web | P2 |
| Cuando la wallet no llega al nodo de Aztec, la transacción pasa por `/api/aztec/node`, con sesión iniciada | Nuestro servidor une cuenta, IP y transacción | P3 |
| Mapas de OpenStreetMap, GIF de GIPHY y la biblioteca de wallets de Reown | Cada empresa ve la IP | P1.1 los mide |

---

## 4. Decisiones de diseño

### 4.1 Primero callar, después esconder
Un dato que no se envía no hay que protegerlo. El orden es: no decirlo; si hace falta, decirlo de todos a la vez; si no se puede, decirlo sin nombre; y solo al final, esconderlo con criptografía. La presencia era del primer y segundo tipo, y no necesitó ninguna.

### 4.2 Mixnet
Candidata: **Nym**. Desde noviembre de 2026 tiene un SDK para el navegador, y `@nymproject/mix-websocket` lleva conexiones `wss://` por su red de cinco saltos.
- Solo texto, solo en modo reforzado y solo hacia `wire`. Ni llamadas, ni archivos, ni pagos, hasta medirlo.
- **Lo que tapa:** la IP. **Lo que no:** la sesión. Si el servidor pide una cuenta para dejar entrar, sigue sabiendo quién es. Una mixnet delante de una puerta con nombre esconde poco, y hay que decirlo así en la pantalla.
- Se mide antes de decidir: peso del WebAssembly, tiempo de la primera conexión, mediana y 95 de cada 100 de un mensaje, y qué pasa si Nym no contesta. Si no contesta, la app lo dice y **no** sale por el camino normal.

### 4.3 Tráfico de relleno
- Un envío falso es un mensaje cifrado normal de 256 B con una clase que el que lo recibe tira. Desde fuera no se distingue.
- Salen al azar, uno por minuto de media, solo con la app abierta. En un chat de dos son unos 318 B cada uno: cuatro horas al día, **76 KB por persona**.
- El servidor los guardaría 90 días como a los demás. **Antes** hay que borrar lo ya entregado a todos los dispositivos. Sin eso, no se enciende.
- No tapa las horas en que la app está cerrada. Eso es `docs/research/WAKEUP_PRIVACY.md`, y sigue sin probarse en un móvil.

### 4.4 Comisiones
`docs/PRIVATE_FEES.md` tiene los cuatro pasos y el código los cumple, incluido no pagar nunca en público sin permiso. Faltan los pasos 3 y 4: dos pagos reales de 0,01, que **aprueba el operador**. Crear la cuenta seguirá pagándose con Fee Juice propio, y se dice.

### 4.5 Cuánta gente hay
- Un número en la wallet: cuántas transacciones distintas ha pagado el contrato común en 7 días. Si son pocas, dilo.
- Antes de sacar dinero, mira en el dispositivo si esa cantidad es rara entre los depósitos públicos de los últimos 30 días. Si solo hay una igual, avisa: cualquiera puede unir las dos.

### 4.6 Los contactos salen del servidor
Es la tarea con más efecto de todo el documento: con sus sustitutos, quita cuatro filas de M1. Hoy la tabla sirve para cuatro cosas, y cada una necesita su sustituto antes de borrarla.

| Para qué sirve | Sustituto |
|---|---|
| Que un dispositivo nuevo encuentre sus chats | El grupo de los dispositivos propios (`WIRE_SPEC.md` §4) |
| Presencia | Señal efímera dentro del chat, con clave aparte (`WIRE_SPEC.md` §12) |
| Quién ve tu foto y tu información | La foto se cifra con una clave que viaja en cada chat. El servidor guarda bytes |
| Historias | Lo mismo: la clave va por el chat, no por la ficha |

### 4.7 Wire 2: el servidor ordena y no sabe a quién
No antes del 1 de febrero, y nunca a la vez que el paso desde XMTP.
- **Alcance:** solo chats de dos. Ahí no hay administradores, y las reglas las comprueban los dos lados.
- **Buzón** con nombre al azar, acordado dentro del chat. El nombre de hoy sale de las dos direcciones, y quien las tenga puede calcularlo.
- **Escribir** pide una ficha anónima (Privacy Pass, RFC 9578): el servidor sabe que quien escribe es de aquí y no quién. Así siguen los límites.
- **Leer** va en otra conexión, sin cuenta.
- **Lo que se pierde:** el servidor deja de comprobar quién manda. Por eso los grupos y las comunidades, que se moderan, siguen en Wire 1.
- **Punto de partida publicado:** *Generic Anonymity Wrapper for Messaging Protocols* (eprint 2025/1619), uno de cuyos autores es de Signal, y Hashimoto y otros (CCS 2022) para MLS.
- **No repitas el error conocido:** esconder solo al remitente no basta. Con las confirmaciones de entrega, un servidor puede unir a dos personas en pocos mensajes (Martiny y otros, NDSS 2021). Las confirmaciones viajan por el mismo buzón y con espera al azar, o no viajan.

### 4.8 Negabilidad
- **Hoy:** quien guarde un mensaje puede enseñar una firma válida. Dilo en la ayuda.
- **Propuesta:** la clave que firma en un grupo se cambia cada cierto tiempo y la anterior se **publica** dentro del grupo. Desde ese momento cualquiera pudo haber firmado, y la firma vieja no prueba nada. Es la idea de OTR, llevada a MLS.
- **Choca con la moderación:** una denuncia con prueba (`WIRE_SPEC.md` §12) necesita justo lo contrario. Decide el operador (D4). En comunidades públicas, no.
- No se construye sin que lo lea antes un criptógrafo de fuera.

### 4.9 Mensaje y pago
En modo reforzado, el aviso del pago espera entre uno y diez minutos, al azar. Quien cobra ve la nota en su wallet por su cuenta. La persona lo sabe antes de pagar y puede elegir «avisar ya». La espera sobrevive a cerrar la app: si el aviso no sale, no se pierde.

### 4.10 Firmas poscuánticas
El borrador `draft-ietf-mls-pq-ciphersuites` define también suites con ML-DSA, y no es todavía un RFC. El motor usa hoy ML-KEM con X25519, que protege lo que se graba ahora. Una firma solo importa cuando exista el ordenador cuántico, así que se espera al número definitivo y se cambia con `ReInit`, que ya está ensayado con la librería.

---

## 5. Fases y tareas

Una tarea es un PR. **Prueba que falla primero**, después el cambio.

### P1 · Dejar de decir lo que no hace falta *(enero; no toca los mensajes)*

| Tarea | Está hecha cuando |
|---|---|
| **P1.1** Un programa que abre la app, chatea, llama y mira un perfil, y apunta cada petición: a quién va, si nombra a otra persona y si un tercero ve la IP | `scripts/privacy/leaks.mjs` deja una tabla. Se rellenan M3 y M4. Si se quita la mejora de la presencia, el programa la encuentra |
| **P1.2** El marcador no sube | Un test falla si `SERVER_CAN_READ` tiene más filas que `lib/privacy/budget.json`, o si aparece un dominio que no está en la lista |
| **P1.3** Señal de llamadas propia y sin nombre | Cada sesión usa un identificador al azar, que viaja en la oferta cifrada. La nube de PeerJS no aparece en P1.1. Compatible con las versiones anteriores durante 30 días |
| **P1.4** Modelo de amenaza nuevo | Una tabla por atacante: contacto, tercero, nuestro servidor, dos servidores juntos, proveedor de internet, Apple y Google, y quien lee la cadena. Cada casilla dice qué aprende y qué prueba lo enseña |
| **P1.5** Dispositivo nuevo de quien eligió «Nadie» | No dice nada hasta que llegan sus ajustes. Hoy podría salir en línea unos segundos: **sin comprobar** |

### P2 · Contactos, perfiles e historias *(febrero y marzo, con el motor propio en marcha)*

| Tarea | Está hecha cuando |
|---|---|
| **P2.1** Presencia dentro del chat | `/api/chat/presence` no existe. Fuera «Cuándo estás en línea» de M1 |
| **P2.2** Foto e información con clave de perfil | El servidor guarda bytes. Quien no tiene la clave no ve nada |
| **P2.3** Historias cifradas | Fuera «Estados» de M1 |
| **P2.4** Contactos fuera del servidor | La tabla se vacía con copia, después de P2.1 a P2.3. Fuera «Tu lista de contactos» y «Solicitudes» |
| **P2.5** Buscar un nombre sin decir cuál | La app pide un trozo del registro por el principio de su hash y busca dentro. El registro de nombres (`NAME_TRANSPARENCY.md`) sigue probándose |
| **P2.6** La vista previa va dentro del mensaje | La hace quien escribe, una vez. Quien recibe no pide nada. Fuera «Enlaces» de M1 |
| **P2.7** Ajustes cifrados | El servidor guarda bytes, menos los que él aplica |
| **P2.8** El texto de un aviso no pasa por nuestro servidor | `/api/push/send` no existe: el relay despierta al dispositivo y él escribe el aviso (`WAKE_SPEC.md`). Fuera «Texto en los avisos» de M1 |

Quedan siete: nombre de usuario, dirección IP, los ajustes que el servidor aplica, regalos, publicaciones de comunidades públicas, tickets de soporte y cuándo se despierta un dispositivo.

### P3 · Pagos *(la mitad depende del operador)*

| Tarea | Está hecha cuando |
|---|---|
| **P3.1** Comisiones privadas | Pasos 3 y 4 de `PRIVATE_FEES.md`, con los dos hashes en `deployments/aztec-mainnet.json` |
| **P3.2** Cuánta gente hay, y cantidades raras (4.5) | El aviso sale con una cantidad única y no con una común |
| **P3.3** Espera entre pago y aviso (4.9) | Un simulador empareja mensajes y transacciones por la hora, antes y después |
| **P3.4** Relay del nodo sin cuenta | La transacción entra con una ficha anónima. Nuestro servidor no puede unirla a una sesión |

### P4 · Lo que llega con el motor propio *(puerta del 15 de enero, `docs/wire/DIA_DEL_PASO.md`)*

| Tarea | Está hecha cuando |
|---|---|
| **P4.1** Los seis ataques que faltan | M8 en 22. W16 y W17 (control y G7), los primeros |
| **P4.2** El registro de cuentas (W3) | Un servidor que enseña una lista a uno y otra a otro queda descubierto |
| **P4.3** Buscar una frase en **todo** el perfil del navegador | M5: no aparece en OPFS, IndexedDB, localStorage ni la caché. Con la app abierta y cerrada, en tres navegadores |
| **P4.4** Un criptógrafo de fuera | Lee `WIRE_SPEC.md`, `wire-policy` y `wire-core`. Su informe se publica entero |

### P5 · Modo reforzado *(primavera)*

Se enciende aparte de «Máxima privacidad», porque tarda y gasta. Dice cuánto antes de encenderse.
1. **P5.1** Nym para el texto (4.2), con su medida.
2. **P5.2** Borrar lo entregado, y después tráfico de relleno (4.3).
3. **P5.3** Confirmaciones con espera al azar.
4. **P5.4** Avisos con horario fijo (`WAKEUP_PRIVACY.md`), en un iPhone y un Android reales.

### P6 · Wire 2 *(verano)*
Especificación, simulador con las mismas trece leyes, lectura de fuera, y solo entonces la app. En ese orden.

### P7 · Investigación
Negabilidad (4.8). Pruebas dirigidas a una persona (idea 14). Mensajes que viajan de móvil en móvil (idea 11). Modelo formal de la cadena de dispositivos y de la entrada en un grupo, con Tamarin o ProVerif. Segundo operador para los buzones ciegos (`BLIND_MAILBOXES.md` §7).

---

## 6. Ataques que hay que intentar

Cada uno con su programa. Un ataque que nunca acierta no prueba nada: junto a cada uno va el caso en que **tiene** que ganar.

| | El atacante | Tiene | Tiene que ganar si |
|---|---|---|---|
| X1 | Nuestro servidor | Todas sus peticiones y su base de datos de un día | Se deshace la mejora de la presencia |
| X2 | Un desconocido | Solo la dirección de una persona | La persona no ha ocultado nada |
| X3 | El servidor de mensajes | Horas, tamaños y grupos | El motor es Wire 1 |
| X4 | Quien lee la cadena y el servidor, juntos | Horas de transacciones y de mensajes | El aviso sale al momento |
| X5 | El proveedor de internet | Tamaños y horas de la conexión | No hay relleno |
| X6 | Quien copia el perfil del navegador | Los ficheros, sin el dispositivo abierto | El chat sigue en XMTP |
| X7 | Un contacto | Un mensaje guardado, para enseñarlo a un tercero | No se ha publicado la clave (4.8) |

---

## 7. Lo que decide el operador

| | Pregunta | Recomendación |
|---|---|---|
| D1 | ¿Dos pagos reales de 0,01 para encender las comisiones privadas? | Sí. Es lo que más mejora los pagos y el código está escrito |
| D2 | Auditoría externa. El ADR 007 (17-dic) dice que no hace falta. El 27-dic el operador dijo que la quiere | Actualizar el ADR. Empezar por P4.4, que es más corta |
| D3 | ¿Puede fallar una entrega antes que perder el anonimato en modo reforzado? | Sí, y que la app lo diga |
| D4 | ¿Negabilidad o denuncias con prueba? | Negabilidad en chats de dos; prueba en comunidades |
| D5 | ¿Quién lleva el segundo servidor de los buzones ciegos? | Una organización ajena. Si es nuestra, no protege de nosotros |
| D6 | La Política de privacidad dice que la última hora en línea se guarda 30 días, sin distinguir. Desde este cambio, a quien elige «Nadie» no se le guarda | Texto para el abogado (OD-8). Aquí no se toca |

---

## 8. Lo que no se hace

- No se escribe criptografía propia. Se usa la publicada, sin cambiarla.
- No se dice «invisible», «imposible de rastrear» ni «años luz» en la app ni en X. Se enseña el marcador.
- No se enciende nada de P5, P6 o P7 para todos por defecto.
- No se cambia el protocolo de mensajes entre hoy y el 1 de febrero, salvo para cerrar un fallo.
- No se fusiona nada desde el 31-dic a las 18:00 UTC hasta comprobar la mañana del 1 (`docs/runbooks/acceso-1-enero-2027.md`).
- No se promete privacidad frente a los dos servidores ciegos juntos, ni frente a quien ya está dentro del teléfono.

---

## 9. Reparto y calendario

| Cuenta | Lleva | No toca |
|---|---|---|
| 1 | P1.3, P4.1, P4.2, P4.3 | `lib/aztec/` |
| 2 | P1.1, P1.2, P1.4, P1.5, y después P2 | `engine/`, `lib/calls/` |
| 3 | P3 | `lib/wire/`, `app/api/chat/` |

| Fecha | Qué |
|---|---|
| 1 de enero | Lanzamiento |
| 8 de enero | Copia de prueba del motor en marcha, como tarde |
| 15 de enero | Puerta del motor. P1 cerrada |
| 1 de febrero | XMTP apaga su red |
| Marzo | P2 y P3 cerradas |
| Primavera | P5 |
| Verano | P6 y la auditoría |

## Fuentes de fuera

- Nym: [mix-websocket](https://nym.com/docs/developers/mix-websocket) y [mix-fetch](https://nym.com/docs/developers/mix-fetch). SDK para wallets y dapps, [5 de noviembre de 2026](https://cryptobriefing.com/nym-mixnet-sdk-wallets-devcon-8/).
- [Improving Signal's Sealed Sender](https://ndss-symposium.org/ndss-paper/improving-signals-sealed-sender), NDSS 2021.
- [Generic Anonymity Wrapper for Messaging Protocols](https://eprint.iacr.org/2025/1619), 2025.
- [ML-KEM and Hybrid Cipher Suites for MLS](https://datatracker.ietf.org/doc/draft-ietf-mls-pq-ciphersuites/), borrador del IETF.
- [Oblivious HTTP](https://www.rfc-editor.org/rfc/rfc9458.html), RFC 9458. Mirado y descartado por ahora: esconde la IP, y nuestras peticiones llevan la sesión. Vuelve cuando haya fichas anónimas (4.7).
