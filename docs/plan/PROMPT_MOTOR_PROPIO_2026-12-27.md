# PROMPT · Motor de mensajería propio: Ledger Chat sin XMTP

> Versión 2 · 27-dic-2026 · escrito sobre `main` en `e5f4357`.
> **Cambios de la versión 2**, encontrados al preparar su auditoría (`PROMPT_AUDITORIA_MOTOR_PROPIO_2026-12-27.md`, Parte 4): lo efímero lleva clave propia (6.6), el nombre del grupo no va en la ficha (6.2 y 6.10), los repetidos se descartan por grupo, dispositivo y número (6.3), los huecos del final (6.4), qué puede proponer el servidor (6.5), qué protege la doble puerta (6.8), la excepción de las carteras de contrato (6.1), una segunda versión de las reglas (E8) y las fechas de F8 (Parte 10).
> Sustituye a `PROMPT_XMTP_PROPIO_2026-12-24.md` como camino principal. Aquel queda como plan B hasta la puerta del 15 de enero (Parte 10).
> `CLAUDE.md` y `PROTOCOLO_MAESTRO.md` siguen mandando sobre este documento.
> «Ledger Wire» es un nombre de trabajo. El definitivo lo elige el operador (O2).

**Para arrancar, guarda este archivo en `docs/plan/` y pega esto en Claude Code:**

```text
Eres el ingeniero principal del motor de mensajería propio de Ledger Chat.
Lee entero docs/plan/PROMPT_MOTOR_PROPIO_2026-12-27.md y sigue la Parte 2.
Trabaja en la primera fase sin cerrar. Un PR por tarea, pequeño y sin fusionar.
Tienes permiso para crear ramas claude/wire-*, subirlas y abrir PR. Nada más.
No me esperes entre tareas. Al cerrar la sesión dime, en diez líneas:
qué funciona y con qué prueba, qué no está comprobado y qué necesitas de mí.
```

## Índice

1. Misión y qué significa «terminado»
2. Protocolo de cada sesión
3. Lo que ya se sabe, con su evidencia
4. En qué tiene que ser mejor
5. Arquitectura: decisiones cerradas
6. El protocolo, pieza a pieza
7. Las leyes del motor
8. Fases
9. Ataques que hay que intentar
10. Calendario, puertas y plan B
11. Decisiones que solo toma el operador
12. Lo que no se hace
13. Reparto entre tres cuentas
14. Plantillas y primera orden

---

## 1. Misión y qué significa «terminado»

Ledger Chat envía hoy todos sus mensajes con el SDK de XMTP por la red alojada de XMTP Labs. Esa red cierra el **1 de febrero de 2027**. La misión es construir el motor, el servidor y el protocolo de mensajería de Ledger Chat, y pasar a la gente a ellos sin que pierda sus chats.

**Sin XMTP** significa: ni su red, ni su servidor, ni su SDK, ni su código. Lo comprueba una orden, no una opinión.

Está terminado cuando se cumplen las diez, cada una con su prueba enlazada:

1. `npm run check:no-xmtp` da cero paquetes `@xmtp/*` en `package.json`, `package-lock.json` y `packages/`, cero peticiones a dominios de XMTP y cero módulos suyos en el paquete compilado.
2. Un iPhone y un Android reales se escriben en privado y en una community cifrada con el motor propio.
3. Un millón de mensajes simulados con cortes, cierres y reordenamientos: ninguno perdido y ninguno repetido.
4. Un dispositivo nuevo entra en todos sus chats sin que nadie más esté conectado.
5. Todo mensaje nuevo, privado o de community cifrada, lleva cifrado poscuántico.
6. La copia guardada en el dispositivo está cifrada, y un programa lo demuestra buscando una frase en los ficheros.
7. El historial del SDK antiguo se importa con nuestro propio lector, y el recuento coincide.
8. Todos los ataques de la Parte 9 tienen su prueba en verde, o una aceptación escrita del operador.
9. La vuelta atrás se ensayó una vez de verdad.
10. Los textos de la app, la privacidad y la documentación dicen lo que hace el código.

**Sobre «perfecto»:** nadie puede demostrar que no queda ningún fallo. Lo que se exige es que cada afirmación tenga su prueba, que cada fallo encontrado deje un test, y que lo no comprobado se diga. No escribas «perfecto», «imposible de hackear» ni «sin fallos» en ningún sitio.

---

## 2. Protocolo de cada sesión

**Al empezar**
1. `git fetch origin main` y rama nueva desde `origin/main`: `claude/wire-fN-tema`.
2. Mira los PR abiertos. Si uno toca los mismos ficheros, coordina antes de editar.
3. Lee la fase activa (Parte 8), `docs/wire/STATUS.md` y las últimas entradas de `EXECUTION_LEDGER.md`.
4. Ejecuta las pruebas de la zona **antes** de tocar nada y guarda el resultado como línea base.

**Al trabajar**
1. Primero la prueba que falla. Después el cambio. Después la misma prueba en verde.
2. Un PR hace una sola cosa. Si pasa de unas 600 líneas de código, divídelo.
3. Cada PR puede fusionarse solo y en cualquier momento. `main` es producción: con el interruptor apagado, la app se comporta igual que antes.
4. La API de OpenMLS cambia entre versiones. Léela en el código instalado (`~/.cargo/registry`), nunca de memoria.
5. Si un dato de la Parte 3 resulta falso, para, corrígelo aquí en el mismo PR y dilo.
6. Antes de abrir el PR, relee tu cambio como atacante: *¿qué dato ajeno acepto o enseño antes de comprobarlo?*

**Al cerrar**
1. Las comprobaciones de `PROTOCOLO_MAESTRO.md` §8 y, si tocaste Rust, `cargo test`, `cargo clippy -- -D warnings`, `cargo deny check` y `cargo audit`.
2. Informe en `docs/audit/VERIFICATION_<fecha>_WIRE_<TEMA>.md` y una entrada en `EXECUTION_LEDGER.md`.
3. PR abierto y sin fusionar. Vuelve a leer su estado en GitHub antes de informar.

**Idioma:** código, comentarios, especificación y mensajes de commit, en inglés. Planes para el operador, en español. En los documentos se escribe «el operador», nunca su nombre.

**Límites del entorno en la nube**
- `static.rust-lang.org` está bloqueado por defecto, así que `rustup target add wasm32-unknown-unknown` falla **[medido, 27-dic]**. Dos salidas: el operador permite ese dominio en la configuración de red de Claude, o el WebAssembly se compila en GitHub Actions.
- El motor de Prisma no se descarga. Compara siempre los fallos con los de `main`.

---

## 3. Lo que ya se sabe, con su evidencia

Marcas: **[medido]** ejecutado · **[código]** leído en el repositorio o en el paquete · **[fuente]** publicado por su autor · **[sin verificar]** hay que comprobarlo.

### 3.1 El punto de partida

| Hecho | Marca |
|---|---|
| El chat ya habla con un contrato propio, `lib/xmtp/contract.ts`. Una regla de ESLint impide importar el SDK fuera de su adaptador | [código] |
| En la app, el SDK solo se importa en `lib/xmtp/client.ts` y `lib/xmtp/v8/`. El agente (`packages/ledgerchat-agent`) lo importa aparte | [código] |
| 818 ficheros nombran XMTP. 339 son de código o configuración; el resto, documentos y pruebas | [medido] |
| `scripts/xmtp/every-message.mjs` ya prueba tres dispositivos con cortes y cierres, en un navegador real | [código] |
| El backend de XMTP en Fly no tiene a nadie dentro | [código] |

### 3.2 Lo que permite prescindir de XMTP

| Hecho | Marca |
|---|---|
| **El identificador de cada persona se puede calcular sin XMTP:** `sha256(dirección en minúsculas + "1")`. Para `0xd8da…6045` sale `673c5ae5…`, el mismo que da el SDK 5.2. Las pruebas G7 y `lib/same-person` siguen valiendo | [medido, 27-dic] |
| **El historial antiguo se puede leer sin XMTP:** la base del SDK 5.2 es SQLite sin cifrar, en `.opfs-libxmtp-metadata/.opaque`. El texto está en `group_messages.decrypted_message_bytes`, con `sent_at_ns` y `sender_inbox_id` | [código] |
| `lib/xmtp/db-rollback.ts` ya sabe abrir esos ficheros y reparar una escritura cortada | [código] |
| XMTP usa por debajo OpenMLS, una biblioteca abierta de otro equipo, en una copia propia fijada a un commit. Es la pieza que hace el cifrado de grupo | [código, libxmtp del 18-dic] |

### 3.3 Las bibliotecas de cifrado de grupo (MLS, RFC 9420)

| Biblioteca | Licencia | Auditoría externa | Poscuántico | Decisión |
|---|---|---|---|---|
| **OpenMLS 0.10.0** (Rust) | MIT. Una pieza que usa, `hpke-rs`, es MPL-2.0: se puede usar sin cambiarla, y hay que decir dónde está su código **[medido, 27-dic]** | Sí: SRLabs, informe final de marzo de 2026. Ocho hallazgos, uno alto; siete corregidos y uno bajo pendiente a 27-may **[fuente]**. La 0.10.0 es posterior a lo auditado | Sí, tras una opción de compilación | **Elegida** |
| mls-rs 0.58.2 (Rust, AWS) | Apache o MIT | «No ha recibido una auditoría completa», según su README | Sin verificar | Segunda opinión en las pruebas |
| ts-mls 2.0.1 (TypeScript) | MIT | No, según su README | Sin verificar | Segunda opinión en las pruebas |

### 3.4 Cuánto pesa el cifrado poscuántico **[medido, 27-dic]**

OpenMLS 0.10.0 con `openmls_rust_crypto` 0.7.0, compilado en nativo, texto de 50 letras y relleno a 256 bytes.

| | Clásico (`0x0001`) | Poscuántico (`0x0011`) |
|---|---:|---:|
| **Un mensaje** | 318 B | **318 B** |
| Paquete de claves de un dispositivo | 333 B | 2.703 B |
| Crear un chat de 2 dispositivos (cambio + bienvenida) | 1,7 KB | 11,4 KB |
| Añadir de golpe a 49 dispositivos | 17 KB | 142 KB |
| Añadir de golpe a 249 dispositivos | 85 KB | 685 KB |
| Renovar claves en un grupo de 50 recién creado | 4,7 KB | 67 KB |
| Renovar claves en un grupo de 250 recién creado | 21 KB | 307 KB |
| Enviar / recibir un mensaje, grupo de 50 | 0,07 / 0,08 ms | 0,09 / 0,10 ms |

Conclusión: **el mensaje no crece; crecen las entradas, las salidas y las renovaciones.** Las renovaciones se midieron justo después de llenar el grupo, que es el peor caso. Agrupa los cambios de miembros y reparte las renovaciones en el tiempo.

**En WebAssembly [medido, 27-dic, Chrome 159]:** 360 KB en brotli con `openmls_rust_crypto` y 415 KB con `openmls_libcrux_crypto`, sin almacén ni historial. Primer chat a los 64 ms; con el procesador seis veces más lento, 0,4 s. Los números al día están en `docs/wire/STATUS.md`.

**Sin medir:** cualquier móvil.

### 3.5 Lo que aún se mueve fuera

- Las suites poscuánticas de MLS son un borrador del IETF (`draft-ietf-mls-pq-ciphersuites-09`, 23-dic). El IESG lo vuelve a ver el 7-ene y hay una objeción abierta **[fuente]**. Sus números pueden cambiar. No bloquea: nadie más usa nuestra red. Obliga a poder cambiar de suite sin romper chats (6.9).
- La transparencia de claves del IETF (`draft-ietf-keytrans-protocol-06`) sigue en borrador **[fuente]**.

---

## 4. En qué tiene que ser mejor

«Mejor» es una tabla con pruebas. Cada fila sale de un problema que la gente de Ledger Chat ha tenido o tiene hoy.

| # | Hoy, con XMTP | Con el motor propio | Cómo se demuestra |
|---|---|---|---|
| M1 | Lo poscuántico está hecho solo para privados, y apagado | Encendido siempre: privados, grupos y communities cifradas | Un test falla si se crea un grupo con otra suite |
| M2 | La copia del dispositivo no está cifrada | Cifrada entera | `local-db-encryption.mjs` adaptado: no encuentra la frase |
| M3 | Un dispositivo nuevo espera a que otro esté abierto (R2, T11) | Entra solo, en segundos | Prueba con todos los demás apagados |
| M4 | Entrar en una community cifrada necesita a un miembro conectado | Basta una invitación firmada | La misma prueba, con cuenta nueva |
| M5 | Dos conversaciones debajo del mismo chat: mensajes «enviados» que no llegaban (C1-011) | Imposible: un solo grupo por pareja | Dos altas simultáneas dan un solo grupo |
| M6 | 1 de cada 20 cierres a propósito duplica un mensaje (C1-015) | Cero | Un millón de mensajes simulados |
| M7 | Una sola ventana abierta | Todas las ventanas a la vez | `two-windows.mjs` adaptado |
| M8 | Importar 1.000 mensajes: unos 20 s, con el chat parado | Menos de 2 s, con el chat en uso | Misma base de prueba, mismo ordenador |
| M9 | Motor de 11,5 MB, o 43,3 MB con el SDK 8 (3,1 y 4,7 MB en brotli) | Meta: 2 MB en brotli | Medido en F0, vigilado en la CI |
| M10 | Las listas se cortan en 100 sin avisar (T3) | Sin cortes | 101 chats y 1.001 mensajes |
| M11 | La caducidad del servidor no borra filas | El borrado es real y se mide | Tamaño de la base, antes y después |
| M12 | Si el servidor calla un mensaje, nadie lo nota | El que recibe ve que falta uno | El ataque W7 |
| M13 | «Escribiendo» y «leído» ocupan sitio como mensajes | «Escribiendo» no se guarda; «leído» se agrupa | Filas por conversación |
| M14 | Si el motor no arranca, tampoco se ven las communities abiertas (T10) | Se ven | Motor bloqueado a propósito |

**Dónde no será mejor el primer día, y hay que decirlo:** el código de XMTP lleva años en uso y el nuestro, cero. Es muy difícil que tenga una auditoría externa completa el día del corte (O6). Tampoco esconde quién habla con quién: el servidor lo sigue viendo (6.10).

---

## 5. Arquitectura: decisiones cerradas

```text
 Móvil o navegador                                        Fly.io
┌──────────────────────────────────────┐        ┌─────────────────────────────┐
│ Pantallas (React)                    │        │ wire-server (Rust)          │
│   │ contrato ChatClient, sin cambios │        │  · ordena cada grupo        │
│   ▼                                  │        │  · comprueba cada cambio    │
│ lib/wire (TypeScript, fino)          │  WSS   │  · guarda sobres cerrados   │
│   │ mensajes a un Worker             │◄──────►│  · nunca tiene una clave    │
│   ▼                                  │        │             │               │
│ wire-core (Rust → WebAssembly)       │        │             ▼               │
│   OpenMLS · reglas · bandeja         │        │        PostgreSQL           │
│   SQLite cifrado en OPFS             │        └─────────────────────────────┘
└──────────────────────────────────────┘
        wire-core y wire-policy son el MISMO código en los dos lados
```

| # | Decisión | Por qué |
|---|---|---|
| E1 | El protocolo, el motor, el servidor y el almacén son nuestros. **Las primitivas criptográficas y el árbol de MLS, no:** OpenMLS, con versión exacta y copia en `vendor/openmls` | Inventar criptografía es la forma más rápida de que alguien lea los mensajes. La biblioteca es abierta y MIT, y la copia evita depender de que siga publicada |
| E2 | Suite `0x0011`: X25519 + ML-KEM-768, AES-256-GCM, SHA-384 y Ed25519 | Protege lo que alguien grabe hoy para abrirlo con un ordenador cuántico. Cuesta casi lo mismo que `0x0010` (3.4). La firma sigue siendo clásica: ML-DSA llega en F12 |
| E3 | Un solo motor en Rust: WebAssembly para la web, nativo para el agente y el servidor, y más adelante las apps nativas | Una implementación, una batería de pruebas |
| E4 | El núcleo no hace red, disco, reloj ni azar: los recibe de fuera | Permite simular años de uso en minutos y repetir cualquier fallo con su semilla |
| E5 | El servidor da a cada grupo un orden único, y acepta un cambio de miembros solo si parte de la época actual | Los grupos no pueden partirse en dos versiones |
| E6 | El cambio del grupo, el mensaje abierto y el cursor se guardan en **una** transacción de SQLite | Cerrar la app en cualquier instante no pierde ni repite nada |
| E7 | Un mensaje se cifra una vez. Se guarda ya cifrado y se reenvían los mismos bytes con el mismo identificador | Sin duplicados y sin reutilizar claves |
| E8 | Los cambios de grupo viajan firmados y visibles para el servidor (`PublicMessage`), que los comprueba con el mismo código que los móviles | Un miembro malicioso no puede romper un grupo ni saltarse permisos. Costes: el servidor ve quién está en cada grupo, y un error en esas reglas lo cometen los dos lados a la vez. Por eso hay una segunda versión de las reglas, en otro lenguaje y escrita por otra persona a partir de `WIRE_SPEC.md`, solo para comparar en las pruebas |
| E9 | Se puede entrar sin nadie conectado con «external commit» de MLS, y los miembros exigen una autorización firmada | M3 y M4, sin que el servidor pueda colar a nadie |
| E10 | El contrato `ChatClient` no cambia de forma. Se mueve a `lib/messaging/contract.ts` | Ninguna pantalla se reescribe. La limpieza llega después del corte |
| E11 | La red se elige al compilar, nunca por persona ni por porcentaje | Dos redes no se hablan: un reparto dejaría a gente sin sus contactos |
| E12 | No se copia código de libxmtp. Se puede leer para entender | Es nuestro. Si alguna línea se copiara, su licencia MIT obliga a citarla en `NOTICE` |

**Dónde vive cada cosa**

```text
engine/                    espacio de trabajo de Rust
  crates/wire-core/        estado, cola de salida, recepción, chats, historial
  crates/wire-policy/      quién puede hacer qué. Lo usan el cliente y el servidor
  crates/wire-types/       sobres, códigos de error, versiones
  crates/wire-store/       SQLite cifrado; almacén de OpenMLS sobre la misma conexión
  crates/wire-wasm/        puente para el navegador
  crates/wire-server/      servidor
  crates/wire-sim/         simulador
vendor/openmls/            copia fijada, con VENDORED.json y sus huellas
lib/messaging/contract.ts  el contrato
lib/wire/                  adaptador, worker, pestañas, importador
infra/wire/                fly.toml, configuración, migraciones, copias
docs/protocol/WIRE_SPEC.md especificación, en inglés
```

**Reglas del Rust propio:** `#![forbid(unsafe_code)]` en todos los crates menos el puente, donde cada `unsafe` lleva su motivo. Nada de `unwrap`, `expect` ni índices sin comprobar fuera de los tests. Todo lo que llega de la red tiene un tamaño máximo comprobado antes de reservar memoria. Los secretos se borran al soltarse y nunca implementan `Debug`.

---

## 6. El protocolo, pieza a pieza

Esto es el diseño. F1 lo convierte en especificación exacta, byte a byte, antes de programar.

### 6.1 Identidad
- `accountId = sha256(minúsculas(dirección) + "1")`, en hexadecimal. Es el identificador de hoy.
- La clave de la cuenta (cartera o passkey) firma un texto legible: «Este dispositivo puede leer y escribir mis mensajes», con la cuenta, la clave del dispositivo, su número, la fecha y la red.
- Esas altas y bajas forman una **cadena por cuenta**: cada entrada lleva la huella de la anterior. Diez dispositivos como máximo.
- La credencial de cada dispositivo en MLS lleva su alta. **OpenMLS no comprueba credenciales: lo hace `wire-policy`, en cada entrada, en cada cliente, siempre.**
- Las cadenas se apuntan en el registro que solo crece de `docs/security/NAME_TRANSPARENCY.md`, ampliado. Un contacto con un dispositivo nuevo genera un aviso.
- **Carteras de contrato (ERC-1271):** su firma no se puede comprobar sin una red. La comprueba el servidor contra dos proveedores y la app lo marca como «comprobada por el servidor». **Es una excepción a W1, W2 y L11:** para esas cuentas, un servidor malicioso sí podría añadir un dispositivo. Se dice en la pantalla y en `THREAT_MODEL.md`, o no se ofrecen. Cuenta primero cuántas personas la usan.

### 6.2 Chats y grupos
- **Privado:** un grupo MLS con todos los dispositivos de las dos personas. Su id es `sha256("wire/dm/v1" ‖ cuenta menor ‖ cuenta mayor)`. El servidor acepta una sola creación; quien llega segundo se une.
- **Mis dispositivos:** un grupo solo con los propios. Lleva leídos, bloqueos, archivados y ajustes. Sustituye al canal de sincronización de XMTP.
- **Community cifrada:** un grupo por canal, con las reglas dentro del estado del grupo (extensión `wire_policy`): dueño, admins, quién invita, quién escribe y máximo de miembros. Esa extensión va **en claro** en la ficha para entrar, así que solo lleva lo que el servidor necesita para comprobar cambios. El nombre, la foto y la descripción van cifrados con una clave del grupo **[medido: un nombre puesto ahí se lee en la ficha]**.
- Tope inicial: 250 dispositivos por grupo (3.4). Las communities abiertas siguen por nuestro servidor, sin cifrar, como hoy.

### 6.3 Enviar
1. En una transacción: avanza la clave, guarda el sobre cifrado con un `messageId` al azar de 16 bytes y pinta el mensaje.
2. Envía. El servidor mira **primero** si ya tiene ese sobre y después la época: si no, un mensaje aceptado cuya respuesta se perdió recibiría `EpochTooOld` y se guardaría dos veces. Lo guarda, le da su número y **solo entonces** contesta.
3. Sin respuesta, reenvía los mismos bytes. El servidor devuelve el mismo número.
4. Si contesta `EpochTooOld`, el rechazo es definitivo y ese sobre no se entregará. Se vuelve a cifrar con el mismo `messageId` y el mismo contador.
5. El receptor descarta repetidos por **grupo, dispositivo que firma y `messageId`**, los tres a la vez. El `messageId` va también dentro del sobre y tiene que coincidir. Solo por `messageId`, otro miembro callaría un mensaje adelantándose con su número, que el servidor ve.

### 6.4 Recibir
- Un cursor por grupo. Cada sobre se abre, se guarda y mueve el cursor en una sola transacción.
- Cada mensaje lleva el contador de su dispositivo. Si falta uno, la app lo dice: «Falta un mensaje de Ana». Un contador no ve lo que falta **al final**: si el servidor calla los últimos, no hay hueco. Para eso, los dispositivos se dicen de vez en cuando, dentro del cifrado, hasta dónde han visto.
- Orden en pantalla: el del servidor. La hora la pone quien escribe. Si difiere más de dos minutos de la del servidor, se marca.
- Un sobre que no se puede abrir no detiene a los siguientes. Se aparta con su motivo y se cuenta.

### 6.5 Cambios de grupo
- Van en un paquete que se acepta entero o no se acepta: cambio, bienvenidas y la ficha para entrar (`GroupInfo`).
- El servidor lo comprueba con `PublicGroup` de OpenMLS y `wire-policy`. Si dos llegan a la vez, gana el primero y el otro se rehace sobre la época nueva.
- **Entrar sin nadie conectado.** Se permite solo a dispositivos de una cuenta que ya es miembro, o a una cuenta con una invitación firmada por quien puede invitar, con caducidad. Los clientes lo vuelven a comprobar: si el servidor aceptara a un intruso, los móviles se niegan a seguir y avisan.
- **Retirar un dispositivo revocado.** El servidor puede *proponer* su salida, con la baja firmada como prueba. No puede añadir a nadie. MLS deja proponer desde fuera más cosas (altas, cambios de extensiones, claves previas y reinicios), y OpenMLS también: los clientes rechazan todo lo que no sea esa salida.
- **Reparación.** Un cliente que no puede procesar un cambio sale del atasco volviendo a entrar por su cuenta. Nunca restaura una copia vieja del estado.
- Renovación de claves: al entrar, y después una vez por semana, repartida al azar.

### 6.6 Lo efímero
«Escribiendo», «en línea» y las señales de llamada van cifradas, **pero no como un mensaje**. Con OpenMLS, al perder 1.001 mensajes seguidos de una persona ya no se abre ninguno más **[medido, `engine/crates/wire-spike/tests/library_facts.rs`]**, y 1.001 «escribiendo» son 50 minutos. Cada señal lleva una clave de un solo uso sacada del exportador del grupo, del sitio de quien la escribe y de un número al azar. Como esa clave es del grupo, quien está dentro puede fingir la señal de otro: vale para «escribiendo», y una llamada tiene que confirmarse además con un mensaje de verdad. Van por un canal que el servidor reparte y **nunca escribe en disco**. Límite: una cada tres segundos por chat. Si te las pierdes, no pasa nada, y el motor debe demostrar que perder miles no impide abrir el siguiente mensaje.

### 6.7 El almacén del dispositivo
- SQLite con SQLite3MultipleCiphers (`sqlite-wasm-rs`, opción `sqlite3mc`) sobre OPFS, en un Worker propio. Un fichero por cuenta.
- Comprueba que la capa de ficheros respeta un diario a medias. Ese fallo ya dañó bases reales; está corregido en `sqlite-wasm-vfs` desde la 0.3.1, según `lib/xmtp/db-rollback.ts`.
- La clave son 32 bytes al azar, envueltos según O4. Si solo la guarda el navegador, protege poco frente a quien copie el perfil entero: dilo así en los textos.
- **Pestañas:** una lleva el motor (Web Locks) y las demás hablan con ella. Si se cierra, otra toma el relevo en menos de un segundo.
- Buscar dentro de los mensajes se hace aquí, con el índice de texto de SQLite.

### 6.8 El servidor
- Rust, PostgreSQL y un WebSocket binario; HTTP para lo demás. Dos máquinas desde el primer día.
- Tablas: cadenas de cuentas, dispositivos, paquetes de claves, grupos, registro del grupo **partido por días**, bienvenidas y cursores. Caducar es borrar una partición entera.
- Número de orden sin huecos: se bloquea la fila del grupo y se escribe en la misma transacción.
- **Doble puerta:** el token de sesión que ya emite nuestro servidor (ES256, diez minutos, con la clave pública puesta en la configuración, no descargada) **y** la firma del dispositivo sobre un reto. Protege si roban la clave que firma los tokens. **No protege si toman la web:** quien sirve la página sirve también el programa que tiene las claves (`docs/ops/reproducible-builds.md`).
- Paquetes de claves: de un solo uso, 20 por dispositivo y uno de reserva. Límite por solicitante, para que nadie los agote.
- Avisos: se despierta al dispositivo con un aviso vacío, por el sistema que ya existe (`lib/push`).
- Los registros no llevan cuentas, direcciones IP, identificadores de grupo ni tokens.

### 6.9 Versiones
Cada sobre dice su versión de protocolo y su suite. Un cliente viejo ante algo nuevo pide actualizar; nunca lo ignora en silencio. Cambiar de suite se hace con la reinicialización de grupo de MLS (`reinit`, en OpenMLS desde la 0.10). **Ensáyala antes del corte.** Cada formato se apunta en `lib/security/crypto-formats.ts`.

### 6.10 Lo que el servidor sabe
Escríbelo tal cual en `docs/security/THREAT_MODEL.md`: qué dispositivos comparten un chat, cuándo escriben, el tamaño por tramos (256 B, 1 KB, 4 KB, 16 KB y 64 KB), su dirección de red, y quién es dueño y admin de cada grupo. Una cuenta parece anónima y no lo es: sale de una dirección pública y se deshace probando la lista. No sabe el texto, los nombres de grupo ni quién escribió cada mensaje dentro del sobre, aunque puede deducirlo por la conexión. Esconder quién habla con quién es investigación (`docs/research/BLIND_MAILBOXES.md`) y no entra en este encargo.

### 6.11 Historial
- **Del SDK antiguo:** lector propio, solo lectura, sobre los ficheros de `.opfs-libxmtp-metadata`. Primero la reparación de `db-rollback.ts`. Copia grupos, mensajes, autores, horas y bloqueos. Los ficheros antiguos no se tocan ni se borran sin que la persona lo pida.
- **De un dispositivo a otro:** el relevo que ya existe (`lib/sync/history-relay*`), sobre el grupo «mis dispositivos». El estado de MLS nunca se copia: cada dispositivo es uno nuevo.

---

## 7. Las leyes del motor

El simulador las comprueba después de **cada** paso. Si una se rompe, imprime la semilla y se detiene.

| # | Ley |
|---|---|
| L1 | Todo mensaje que el servidor aceptó acaba en todos los dispositivos que eran miembros en ese momento, si se conectan antes de que caduque (O5) |
| L2 | Ningún mensaje aparece dos veces |
| L3 | Todos los dispositivos ven el mismo orden |
| L4 | Dos dispositivos en la misma época tienen el mismo secreto |
| L5 | Ningún grupo tiene dos cambios aceptados para la misma época |
| L6 | Quien sale no abre nada posterior a su salida. Quien entra no abre nada anterior |
| L7 | Ninguna clave de mensaje se usa para dos textos distintos |
| L8 | Un mensaje pintado como «enviado» está guardado en el servidor |
| L9 | Un mensaje escrito nunca desaparece: está enviado, esperando o fallido, y se ve |
| L10 | No hay dos chats privados para la misma pareja |
| L11 | Nadie entra en un grupo sin una autorización que cada miembro ha comprobado |
| L12 | Matar el motor entre dos instrucciones cualesquiera y volver a abrirlo no rompe ninguna de las anteriores |

**El simulador** ejecuta clientes y servidor reales en un solo proceso, con red, disco y reloj inventados. Con cada semilla corta la red, reordena, repite, tarda, llena el disco, adelanta el reloj, mata procesos a mitad de una escritura, añade y expulsa gente y vence claves.

- En cada PR: 2.000 semillas. Cada noche: 200.000. Antes del corte: un millón de mensajes.
- Una semilla que falla se convierte en un test con su número.
- **Comprueba que el simulador ve:** estropea a propósito cada regla, una por una. Si ninguna ley salta, el simulador está mal.

---

## 8. Fases

Cada fase se cierra con su salida demostrada. Las fechas son una propuesta muy justa, no una promesa.

### F0 · ¿Se puede? (27 a 30 de diciembre)
Lo que falle aquí cambia el plan. No escribas nada más hasta cerrarla.
- [ ] Compila OpenMLS 0.10.0 con la suite `0x0011` a WebAssembly: dos personas, un mensaje, en Chromium, Firefox y WebKit.
- [ ] Prueba los dos proveedores, `openmls_libcrux_crypto` y `openmls_rust_crypto`. Elige por este orden: funciona en Safari, verificación formal, tamaño, velocidad.
- [ ] Añade SQLite cifrado sobre OPFS. Comprueba que la frase no aparece en los ficheros.
- [ ] Mide: tamaño en brotli, arranque, enviar, recibir, crear un grupo de 50 y memoria. En ordenador y en un móvil real.
- [ ] Importa una base real del SDK 5.2 (la del laboratorio) con SQL directo y mide el tiempo.
- [ ] Decide cómo se entrega el WebAssembly: compilado en la CI, con huella y reproducible. Railway no debe necesitar Rust.

**Salida:** un informe con números y una frase: seguir o no. **Se para** si no funciona en Safari de iPhone, si pasa de 4 MB en brotli o si el arranque pasa de 3 s en un móvil medio.

### F1 · La especificación (hasta el 3 de enero)
- [ ] `docs/protocol/WIRE_SPEC.md`: cada sobre byte a byte, cada estado, cada error y cada límite, con ejemplos.
- [ ] Modelo de amenazas: qué puede y qué no puede hacer cada atacante, incluido nuestro propio servidor.
- [ ] Vectores de prueba propios, en un fichero que otra implementación pueda usar.
- [ ] Una lectura completa buscando romperla, hecha por una sesión que no la haya escrito.

**Salida:** otra persona podría escribir un cliente compatible solo con ese documento.

### F2 · Núcleo y simulador (hasta el 8 de enero)
- [ ] `wire-types`, `wire-policy`, `wire-core` y `wire-sim`. El simulador crece a la vez que el núcleo, no después.
- [ ] Privado completo: crear, enviar, recibir, reintentar, reabrir.
- [ ] Vectores oficiales de RFC 9420, y mensajes cruzados con mls-rs o ts-mls como segunda opinión.
- [ ] Fuzzing de todo lo que lee bytes ajenos. Una hora por noche.

**Salida:** L1 a L10 y L12 con 200.000 semillas, para privados.

### F3 · Servidor (hasta el 8 de enero, en paralelo)
- [ ] `wire-server` con PostgreSQL, y las mismas pruebas que el servidor simulado.
- [ ] Doble puerta, límites, tamaños máximos, caducidad por particiones y métricas sin datos personales.
- [ ] `infra/wire/`, con los comandos que ejecutará el operador ya escritos.
- [ ] Copia de seguridad y **una restauración ensayada**.
- [ ] Carga: 1.000 y 10.000 dispositivos conectados, y 300 mensajes por segundo durante una hora.

**Salida:** matar una de las dos máquinas en plena carga no pierde ningún mensaje aceptado.

### F4 · Navegador (hasta el 10 de enero)
- [ ] Worker, puente, almacén cifrado, relevo entre pestañas y reconexión con espera creciente.
- [ ] Espacio lleno, almacenamiento borrado por el sistema, app cerrada a mitad de una escritura.
- [ ] Si el motor falla de forma grave, se reinicia solo el Worker. La pantalla sigue viva.

**Salida:** `every-message.mjs` con el motor propio: 1.000 de 1.000 en tres dispositivos y ningún repetido.

### F5 · Grupos, communities y dispositivos (hasta el 13 de enero)
- [ ] Reglas dentro del grupo, invitaciones firmadas, entrada sin nadie conectado, expulsión y salida.
- [ ] Dispositivo nuevo: entra en todos los chats solo. Dispositivo revocado: fuera de todos, y mide cuánto tarda.
- [ ] Migración aditiva de Prisma: columna nueva para el grupo propio. `xmtpGroupId` no se toca hasta F11.
- [ ] Al abrir una community, el dueño o un admin crea su grupo nuevo. Los mensajes de antes siguen a la vista.
- [ ] `lib/communities/welcome-queue*` deja de hacer falta: retíralo en F11.

**Salida:** las doce leyes, con grupos de 3, 50 y 250.

### F6 · Unirlo a la app (hasta el 15 de enero)
- [ ] `lib/wire/adapter.ts` cumple `ChatClient`. **La misma batería de pruebas** pasa contra el adaptador de Labs y contra el propio.
- [ ] Todo lo que cuelga, cada fila con su prueba de dos dispositivos: sincronización, G7, «misma persona», pagos, acuerdos, regalos, llamadas, adjuntos, voz, reacciones, respuestas, encuestas, fijados, mensajes que desaparecen, bloqueos, solicitudes, avisos y agente.
- [ ] La capa `pq-envelope` se retira de los chats nuevos: el motor ya es poscuántico. Lo guardado con ella se sigue leyendo.
- [ ] Las communities abiertas se ven aunque el motor no arranque (M14).
- [ ] Interruptor de compilación `NEXT_PUBLIC_WIRE=1`, declarado en el `Dockerfile` y en `.env.example`. Apagado, el paquete no lleva ni un byte del motor.

**Salida:** los flujos de `PROTOCOLO_MAESTRO.md` §6 relacionados con mensajes, en verde.

### F7 · Historial (hasta el 15 de enero)
- [ ] El importador de 6.11, por partes, sin parar el chat, repetible y cancelable.
- [ ] Prueba con 10.000 mensajes, más de 100 MB, un dispositivo sin espacio y una base cortada a medias.
- [ ] Lo que estaba sin enviar se ofrece para enviarlo de nuevo.

**Salida:** recuento idéntico, y los ficheros antiguos con la misma huella antes y después.

### F8 · Romperlo (13 a 18 de enero)
Primero, los ataques críticos y altos, cerrados el 15. El resto, hasta el 18. Parte 9 completa contra el servidor de pruebas, más carga, caos y móviles reales. Un fallo alto o crítico abierto detiene el corte.

### F9 · Ensayo (15 a 18 de enero)
En un despliegue aparte, con cuentas de prueba: pasar a tres personas con historial, un chat y una community; escribir; volver atrás; anotar qué se pierde.

### F10 · Corte (19 de enero; último día, 26)
Parte 10.

### F11 · Fuera XMTP (14 días después del corte, sin incidentes)
- [ ] Borra `lib/xmtp`, `infra/xmtp-backend`, `scripts/xmtp`, los paquetes, los flags, las rutas, los flujos de CI y la columna antigua.
- [ ] Mueve a `lib/wire/import/` lo único que sigue haciendo falta: el lector del historial antiguo.
- [ ] `npm run check:no-xmtp` pasa a ser obligatorio en la CI.
- [ ] Prepara para el operador el apagado de la app de Fly y de la base que nadie usa.

### F12 · Después
Firmas poscuánticas (ML-DSA), denuncias que se puedan comprobar, segunda región, apps nativas con el mismo motor, grupos de más de 250, y los buzones ciegos cuando alguien de fuera los haya revisado.

---

## 9. Ataques que hay que intentar

Cada fila necesita una prueba que ejecute el ataque y demuestre que no funciona. «Debería estar cubierto» no cuenta.

| # | Ataque | Qué debe pasar |
|---|---|---|
| W1 | El servidor añade un dispositivo suyo a un chat | Todos los clientes lo rechazan y avisan |
| W2 | El servidor da una clave falsa de un contacto | No tiene la firma de la cuenta: rechazada |
| W3 | El servidor enseña una lista de dispositivos a unos y otra a otros | El registro y la comparación dentro del chat lo descubren |
| W4 | Dos cambios para la misma época, a la vez | Uno gana. Nadie se queda fuera |
| W5 | Un miembro manda un cambio mal hecho para romper el grupo | El servidor lo rechaza. Si pasara, los afectados se reparan solos |
| W6 | Un miembro sin permiso expulsa, invita o cambia el nombre | Rechazado en el servidor y en cada cliente |
| W7 | El servidor calla, repite o cambia de orden mensajes | Se detecta lo que falta, también al final aunque más tarde (6.4); lo repetido no sale |
| W8 | Un expulsado vuelve con otro dispositivo o con una invitación vieja | No entra |
| W9 | Una invitación se usa después de caducar, en otro grupo o con otra cuenta | Rechazada |
| W10 | Token ajeno, caducado, de otra audiencia, o sin la firma del dispositivo | Rechazado en todos los casos |
| W11 | Agotar los paquetes de claves de alguien, o llenar sus diez dispositivos | Límite por solicitante; imposible sin su firma |
| W12 | Sobres enormes, árboles gigantes, listas anidadas, longitudes falsas | Error limpio, memoria acotada, el servicio sigue |
| W13 | Copiar los ficheros del navegador | Sin la clave no se lee nada. Di qué ocurre si copian también el perfil |
| W14 | Restaurar una copia antigua del almacén | Se detecta y el dispositivo vuelve a entrar. No reutiliza claves |
| W15 | Dos pestañas, dos cuentas o dos versiones de la app a la vez | Un solo motor por cuenta |
| W16 | Mensajes de control inventados (`__…__`, `hl.*`) | Solo de quien corresponde. Nunca se ve JSON en pantalla |
| W17 | Una prueba G7 de otra persona, red o destinatario | Rechazada |
| W18 | Mirar registros, métricas, errores y avisos | Ni texto, ni claves, ni cuentas, ni direcciones |
| W19 | Medir tiempos o tamaños para saber quién escribe | Escribe qué se deduce. No digas que está tapado si no lo está |
| W20 | Un paquete de Rust o de npm cambiado | Versiones exactas, huellas, `cargo deny` y compilación repetible |
| W21 | Reloj del móvil adelantado o atrasado un año | Los mensajes llegan; las claves caducadas se renuevan |
| W22 | Tirar la web y ver si cae la mensajería | Las sesiones abiertas siguen. Mide cuánto |

**Gravedad:** *crítica* si se leen mensajes ajenos o se suplanta a alguien; *alta* si se pierde un mensaje o cae el servicio; *media* si se filtran metadatos; *baja* el resto. El repositorio es público: lo crítico y lo alto se cuentan al operador en privado antes de escribirlos en él.

---

## 10. Calendario, puertas y plan B

Del 27 de diciembre al cierre de la red de XMTP Labs hay **36 días**. Es muy poco para un motor de mensajería nuevo. Por eso hay dos puertas y un plan B.

| Fecha | Puerta | Si no se cumple |
|---|---|---|
| Mié 30-dic | F0: funciona en Safari y pesa lo previsto | Se avisa ese día y se pasa al plan B |
| Vie 8-ene | F2 y F3: privados sin perder nada en el simulador y con el servidor real | Se recorta: grupos nuevos después del corte |
| Mar 12-ene | Aviso en la app: habrá un cambio y qué hacer | |
| **Vie 15-ene** | **F4 a F7 en verde, y los ataques críticos y altos de F8 intentados y sin abrir** | **Plan B** |
| Lun 18-ene | F8 entera y F9 ensayada, sin críticos ni altos | Se retrasa el corte, con tope el 26, o plan B |
| Mar 19-ene | Corte. Último día posible: martes 26 | Plan B |
| Lun 1-feb | Cierra la red antigua. Desde aquí no hay vuelta atrás | |

**Plan B.** El backend de XMTP que ya está en Fly, con su SDK 8, **solo** como puente para que nadie se quede sin chat el 1 de febrero, y con fecha de retirada escrita. No está listo: le faltan las fases F3 a F7 de `PROMPT_XMTP_PROPIO_2026-12-24.md`. Si se quiere tener de verdad, una cuenta trabaja en él hasta el 15 de enero. Lo que comparten no se tira: contrato, migración de Prisma, avisos, ensayo y vuelta atrás.

**Mínimo para cortar:** privados, communities cifradas, varios dispositivos, historial, adjuntos, llamadas, pagos dentro del chat, bloqueos, avisos y agente. Todo lo demás puede llegar después.

**El día del corte**
1. Copia de las dos bases de datos. Las dos versiones de la app, la nueva y la de vuelta, ya compiladas.
2. Desplegar y comprobar con dos cuentas propias antes de avisar a nadie.
3. Vigilar de cerca las primeras cuatro horas, y a diario durante 14 días.

**Se vuelve atrás si** en 30 minutos falla más del 2 % de los envíos, más del 5 % de la gente no entra, hay **un solo** caso de mensaje visible para quien no debe, o se pierde historial. Lo escrito en la red nueva no aparece en la antigua: el aviso para la gente se prepara antes.

**Qué se puede decir en público, cuando sea verdad**
- «Ledger Chat funciona con su propio motor de mensajería, de código abierto.»
- «Tus mensajes privados van cifrados de extremo a extremo con protección poscuántica. Nuestro servidor los transporta y no puede leerlos.»

**Qué no**
- «Auditado», mientras no haya un informe firmado de fuera (`CLAUDE.md` §1).
- «Criptografía inventada por nosotros»: usamos un estándar y una biblioteca abierta, y es lo que da confianza.
- «Descentralizado», «no depende de nadie», «el más seguro del mundo» o «imposible de hackear».
- «Nadie sabe con quién hablas»: el servidor lo ve.

---

## 11. Decisiones que solo toma el operador

Pregúntalas **una vez**, juntas, al cerrar F0. Mientras no haya respuesta, trabaja con la recomendada y márcalo.

| # | Decisión | Recomendación |
|---|---|---|
| O1 | ¿Se mantiene el plan B hasta el 15 de enero? | **Sí.** Cuesta trabajo que puede tirarse. Sin él, un retraso deja a todo el mundo sin chat el 1 de febrero |
| O2 | Nombre del protocolo | Uno sin «XMTP» ni el nombre de otra empresa. Comprobar marcas antes de publicarlo |
| O3 | Dónde vive el servidor | Fly, app nueva `ledgerchat-wire`, base propia y dominio `wire.ledgerchat.org`. Pide el coste antes de crear nada |
| O4 | Clave de la copia del dispositivo | Passkey al abrir la app, con opción de no pedirla. Más cómodo sin pedirla, pero protege mucho menos |
| O5 | Cuánto guarda el servidor lo no entregado | 90 días, como hoy. Un dispositivo apagado más tiempo pierde lo intermedio, y la app lo dice |
| O6 | Revisión externa | Contratar **antes del corte** a un criptógrafo para leer la especificación, `wire-policy` y `wire-core`, y la auditoría completa después. Si no da tiempo, decirlo en la app |
| O7 | Tope de los grupos cifrados | 250 dispositivos hasta medir en móviles |
| O8 | Red del entorno de Claude | Permitir `static.rust-lang.org`, para compilar WebAssembly sin esperar a la CI |

---

## 12. Lo que no se hace

- Inventar un cifrado, un intercambio de claves o una firma. Tampoco «mejorar» uno publicado.
- Cambiar `vendor/openmls`. Un fallo suyo se comunica a sus autores por su canal de seguridad.
- Fusionar, desplegar, cambiar secretos, crear servicios de pago o mover dominios. Eso es del operador.
- Encender `NEXT_PUBLIC_WIRE` en producción antes de la puerta del 15 de enero.
- Meter un servidor nuestro dentro de un grupo cifrado, o guardar en él una clave que abra mensajes.
- Apagar la autenticación del servidor, ni para probar.
- Borrar o reescribir la base antigua de un dispositivo.
- Tocar `lib/aztec/wallet/keys.ts`, `lib/aztec/wallet/passkey.ts`, la derivación de cuentas, `CUSDC_GATES`, los topes de la beta o los textos legales. Los legales, solo como propuesta (OD-8).
- Hacer transacciones. En Aztec Alpha hay valor real.
- Saltar, borrar o debilitar una prueba para que pase. Una prueba que falla a veces es un fallo.
- Decir que algo funciona sin haberlo ejecutado.

---

## 13. Reparto entre tres cuentas

Con una sola cuenta, sigue las fases en orden. Con tres:

| Cuenta | Trabajo | Carpetas |
|---|---|---|
| 1 · Motor | F0, F1, F2, F4 | `engine/crates/{wire-core,wire-policy,wire-types,wire-store,wire-wasm,wire-sim}`, `vendor/openmls`, `docs/protocol` |
| 2 · Servidor | F3, la parte de servidor de F5, carga y ataques | `engine/crates/wire-server`, `infra/wire`, `app/api/wire`, `prisma`, `.github/workflows` |
| 3 · App | F6 y F7. Hasta el 15 de enero, también el plan B | `lib/messaging`, `lib/wire`, `lib/xmtp`, `packages/ledgerchat-agent`, pantallas |

`WIRE_SPEC.md` es el acuerdo entre las tres. Quien necesite cambiarlo abre un PR solo para eso y avisa a las otras dos en su cuaderno.

---

## 14. Plantillas y primera orden

**Hallazgo**

```text
ID · gravedad · fecha
Qué puede hacer un atacante, en una frase:
Cómo se repite (semilla o pasos):
Causa (fichero:línea):
Arreglo y test que lo vigila:
Qué queda sin cubrir:
```

**Prueba en dos móviles** (la hace una persona)

```text
[ ] A escribe a B. Llega. Segundos: __
[ ] B cierra la app del todo. A escribe. B abre y lo ve.
[ ] A pone modo avión, escribe, lo quita. Sale una sola vez.
[ ] A apaga su móvil. B entra en su cuenta desde un ordenador nuevo y ve sus chats.
[ ] A crea una community cifrada y apaga el móvil. B entra con el enlace y escribe.
[ ] A expulsa a B. B no ve lo que A escribe después.
[ ] Dos pestañas abiertas a la vez en el ordenador. Las dos reciben.
[ ] El historial de antes está y se puede leer. Segundos: __
[ ] Una llamada de un minuto.
Móviles, versiones y capturas: __
```

**Primera orden**

1. Crea `docs/wire/STATUS.md` con las fases, su estado y su prueba.
2. F0, primera tarea: un crate mínimo con OpenMLS 0.10.0 y la suite `0x0011`, compilado a WebAssembly en GitHub Actions, y una página de prueba que cruce un mensaje en los tres navegadores. Un PR.
3. Mide y escribe los números en este documento, en 3.4.
4. Haz al operador las preguntas de la Parte 11, todas juntas.

## Fuentes

- [RFC 9420, el protocolo MLS](https://www.rfc-editor.org/rfc/rfc9420.html) y [RFC 9750, su arquitectura](https://www.rfc-editor.org/rfc/rfc9750.html)
- [OpenMLS](https://github.com/openmls/openmls) y [su auditoría](https://blog.phoenixrd.com/openmls-independent-security-audit/)
- [Suites poscuánticas para MLS](https://datatracker.ietf.org/doc/draft-ietf-mls-pq-ciphersuites/)
- [Transparencia de claves, IETF](https://datatracker.ietf.org/doc/draft-ietf-keytrans-protocol/)
- [mls-rs](https://github.com/awslabs/mls-rs) · [ts-mls](https://github.com/LukaJCB/ts-mls) · [sqlite-wasm-rs](https://github.com/Spxg/sqlite-wasm-rs)
- [Cierre de la red alojada de XMTP](https://blog.xmtp.org/self-hosted-xmtp/)
- En el repositorio: `lib/xmtp/contract.ts`, `docs/plan/PROMPT_XMTP_PROPIO_2026-12-24.md` (T1 a T15), `docs/audit/PRODUCCION/CUENTA_1.md`, `docs/sync/HOW_SYNC_WORKS.md`, `docs/audit/XMTP_HISTORY_2026-12-25.md`