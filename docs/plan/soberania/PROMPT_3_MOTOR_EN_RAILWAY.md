# PROMPT 3 · El motor propio en Railway, sin XMTP y con la mínima memoria

> Escrito el 1-ene-2027 sobre `Ledger-Chat@3d16074` y `Ledger-Chat-Wire@20cb71f`.
> Va en `docs/plan/soberania/`. Ordena y completa `PROMPT_1_MENSAJES_SOBERANOS.md`: las filas A… que se citan aquí son las suyas y siguen valiendo.
> Mandan antes que este texto `CLAUDE.md`, `docs/plan/PROTOCOLO_MAESTRO.md` y `docs/protocol/WIRE_SPEC.md`.

## Para arrancar

Adjunta este archivo en Claude Code, con los dos repositorios a mano, y pega esto:

```text
Eres el ingeniero principal de Ledger Chat y de su motor, Ledger Wire. Lee entero PROMPT_3_MOTOR_EN_RAILWAY.md y ejecútalo en orden, del Bloque 0 al 7.

MISIÓN. Que la gente se escriba por nuestro motor, alojado en Railway, sin XMTP. Nadie pierde un mensaje por el camino. El servidor gasta la menor memoria que se pueda demostrar.

PERMISOS. Puedes crear ramas, subirlas y abrir PR, y medir en local o en GitHub Actions. No fusiones, no despliegues, no crees servicios, no toques secretos ni variables de producción y no gastes dinero. Cada una de esas cosas me la pides con el paso exacto, y esperas mi sí.

MÉTODO. Primero la prueba que falla, después el cambio más pequeño que la cumple. Ninguna mejora cuenta sin un antes y un después, medidos con la misma orden. Si un dato de la Parte 1 ya no es verdad, corrígelo y sigue.

Un fallo crítico o alto me lo cuentas aquí y no lo escribes en el repositorio, que es público. Como mucho dos PR abiertos a la vez.

Al cerrar cada sesión, en diez líneas: qué filas han pasado a verde, con qué orden se repite cada una, qué no has podido comprobar y qué necesitas de mí.
```

---

## 1. De dónde se parte

**Hecho el mismo 1 de enero:** R1-01 a R1-06, R1-08, R1-09 a medias, R2-01 a R2-05, R4-01 y R0-03. Está en Ledger-Chat-Wire #3 y en el PR de esta rama, con su informe: `docs/audit/VERIFICATION_2027-01-01_MOTOR_EN_RAILWAY.md`. Lo que sigue es cómo estaba antes.

Marcas: **[M]** medido el 1-ene-2027 · **[C]** leído en el código de ese día · **[D]** lo dice la documentación de Railway.

### El motor

| Dato | |
|---|---|
| Compila, y pasan 72 pruebas de `wire-types`, `wire-policy`, `wire-log`, `wire-core`, `wire-server` y `wire-sim` | [M] |
| `attack-the-server.sh`: los 16 ataques al servidor aguantan | [M] |
| Está apagado en la app (`NEXT_PUBLIC_WIRE`) y desplegado en Fly.io, no en Railway | [C] |
| La app apunta al commit `20cb71f`, que solo está en la rama `claude/una-sola-fuente` del motor, no en su `main` | [C] |
| La app no llama a `trustLog`: el registro de cuentas (W3) no protege todavía a nadie | [C] |
| No existen la última recogida (A1-01) ni `check:no-xmtp` (A7-01) | [C] |
| El cambio de cifrado (`ReInit`) y la clave aparte de «escribiendo» solo están ensayados en `wire-spike` | [C] |

### Lo que gasta Railway, del 25-dic al 1-ene [M]

| Servicio | Memoria media | Parte de la memoria | Parte de la CPU |
|---|---:|---:|---:|
| `humanity-ledger` (la app) | 512 MB | 57 % | 37 % |
| `xmtp-backend-staging` y `xmtp-postgres` | 177 MB | 20 % | **42 %** |
| Los otros siete | 204 MB | 23 % | 22 % |
| **Todo** | **894 MB** | | 0,033 núcleos |

- Las dos piezas de XMTP casi no las usa nadie: en dos semanas, 8 consultas de mensajes y unas 400 peticiones más, casi todas de robots.
- La app arranca en unos 450 MB y se estabiliza cerca de 645. No hay fuga a la vista. Los picos de 1 a 2,4 GB son dos versiones a la vez durante un despliegue.
- El plan incluye 20 $ de uso al mes y se gastarán unos 12. El motor cabe en lo que ya se paga. En Fly serían unos 13 $ al mes, y unos 50 antes de abrirlo a la gente (`docs/wire/DIA_DEL_PASO.md`).

### La memoria del servidor de mensajes [M]

9.500 conexiones quietas, `wire-load hold`, dos núcleos. Memoria propia del proceso (`RssAnon`):

| | Con 9.500 dentro | Por conexión | Cuando se van todos |
|---|---:|---:|---:|
| Como está hoy | 94,2 MB | 9,8 KB | **94,2 MB: no devuelve nada** |
| Con jemalloc | 96,9 MB | 10 KB | 12,3 MB |
| Con jemalloc y lectura de 1 KB en vez de 4 | **67,5 MB** | **7,1 KB** | **11,2 MB** |

Con ese último cambio, 3.000 mensajes entre 100 dispositivos llegaron todos, una vez y en orden, y la mediana quedó igual (24 y 31 ms, frente a 28 y 28). Se probó con `LD_PRELOAD` y esta configuración: `background_thread:true,dirty_decay_ms:2000,muzzy_decay_ms:0,narenas:2`. Mimalloc y los ajustes de glibc no devolvieron memoria.

---

## 2. Decisiones

| | Decisión | Por qué |
|---|---|---|
| P-1 | Todo en Railway. Es lo que pide el operador el 1-ene-2027 y cambia lo del 31-dic (servidor propio al 100 %) | `selfhost/` se conserva, sin trabajo nuevo |
| P-2 | La app llama al motor por un nombre nuestro, `wire.ledgerchat.org`. Nunca por uno de Railway ni de Fly | La dirección queda escrita en la app al construirla. Con nombre propio, mudarse es cambiar un DNS |
| P-3 | El motor tiene su propio PostgreSQL, separado del de la app | Un fallo o una copia restaurada en uno no toca al otro |
| P-4 | No se inventa cifrado. Se combinan piezas publicadas, y la nueva va siempre junto a la clásica | `WIRE_SPEC.md` y PROMPT_1 §6.4 |
| P-5 | No hay funciones nuevas hasta el 1 de febrero | Cada una habría que probarla en dos redes |

---

## 3. El trabajo

Columna final, la gravedad si sale mal: **C** crítica, **A** alta, **M** media.

### Bloque 0 · Arranque

| # | Qué | Cómo se demuestra | |
|---|---|---|---|
| R0-01 | Comprobar la Parte 1 y mirar qué PR hay abiertos en los dos repositorios | Una línea por dato corregido | M |
| R0-02 | El commit que usa la app está en `main` del motor. PR desde `claude/una-sola-fuente` | En el repositorio del motor, `git branch -r --contains <ese commit>` nombra `origin/main` | C |
| R0-03 | Este plan, apuntado en `docs/plan/README.md` | `test/unit/docs/plans-index.test.ts` | M |

### Bloque 1 · El motor en Railway

Lo que hoy impide que arranque allí, visto en el código o ejecutándolo:

| # | Qué | Cómo se demuestra | |
|---|---|---|---|
| R1-01 | **Imagen.** El `Dockerfile` espera que el contexto sea `engine/`, y vive fuera de esa carpeta. Hacer que se construya desde la raíz del repositorio y fijar las dos imágenes base por su huella | La imagen se construye en Actions desde la raíz, y el binario es el mismo que antes | A |
| R1-02 | **Salud.** El 8080 solo habla WebSocket y a un GET normal no le responde nada. El 9464 contesta 200. En Railway: `PORT=9464` para la comprobación, y el dominio hacia el 8080 | Un contenedor con esas variables pasa la comprobación. El 9464 no tiene dominio | C |
| R1-03 | **Base de datos.** Sin `sslmode=disable` ni certificado, el servidor se niega a arrancar. Usar la dirección privada directa con `?sslmode=disable`: la red privada de Railway va cifrada con WireGuard [D] | Arranca con la dirección privada y se niega con la pública | C |
| R1-04 | **Pooler.** El servidor solo lo reconoce si el nombre empieza por `pgbouncer.` en minúsculas; con `PgBouncer.` lo acepta. Comparar sin mayúsculas y, además, comprobarlo de verdad: al arrancar, mandarse un `NOTIFY` y no decir «ready» hasta oírlo | Delante de un PgBouncer en modo transacción, con cualquier nombre, no arranca y dice por qué | A |
| R1-05 | **Cierre.** Con `SIGTERM`, los dispositivos pasan a la versión nueva sin perder nada | `kill-a-server.sh`, con `SIGTERM` en vez de `kill -9` | A |
| R1-06 | **La guía del operador** con los pasos exactos: servicio, base de datos, variables, dominio, dos réplicas y recuperación a un instante (PITR) desde el primer día. Sin `railway.toml`: Railway dejó de leerlo el 1 de enero de 2027 | Otra sesión, sin contexto, la sigue sin preguntar | A |
| R1-07 | **TLS poscuántico (A4-04).** Railway dice que su puerta negocia `X25519MLKEM768` [D]. Comprobarlo | `openssl s_client -groups X25519MLKEM768 -connect wire.ledgerchat.org:443`, con la salida guardada | A |
| R1-08 | **Lo que ve Railway.** Su registro de peticiones guarda la dirección IP 30 días. Escribirlo en `WIRE_SPEC.md` §8 y proponer el cambio del texto de privacidad (OD-8) | El párrafo y la propuesta | A |
| R1-09 | `deploy.mjs`, `DIA_DEL_PASO.md`, `COPIA_DE_PRUEBA.md` y `outside.json` dejan de nombrar a Fly como destino | `git grep -i 'fly'` en esos ficheros solo da historia | M |

### Bloque 2 · La memoria del servidor de mensajes

| # | Qué | Cómo se demuestra | |
|---|---|---|---|
| R2-01 | La medida, en la CI: 9.500 conexiones, y la memoria dentro y después. Falla si sube más de un 10 % | La prueba cae al volver a la lectura de 4 KB | A |
| R2-02 | jemalloc dentro del binario, con la configuración de la Parte 1, y su licencia en `NOTICE` | 12 MB o menos cuando se van todos | A |
| R2-03 | Lectura de 1 KB. Medir también una respuesta grande y 1.000 dispositivos hablando | La mediana y el p95 no empeoran más de un 10 % | A |
| R2-04 | Los 7,1 KB que quedan: medir cuánto es el buzón de avisos (`mpsc::channel(256)`), los buffers de WebSocket y la ficha de cada persona. Quitar lo que más pese. **Meta: 5 KB. Es una hipótesis** | La tabla de antes y después, pieza a pieza | M |
| R2-05 | Nada de esto abre una puerta | Los 16 ataques de `attack-the-server.sh`, otra vez | C |

### Bloque 3 · La memoria de la app

Es más de la mitad de todo lo que se gasta. Medir antes de tocar.

| # | Qué | Cómo se demuestra | |
|---|---|---|---|
| R3-01 | De qué están hechos los 645 MB: montón de V8, memoria externa, código y lo que no se devuelve. Con `process.memoryUsage()` y una foto del montón al arrancar y a las seis horas, **en una copia, nunca en producción** | Una tabla que sume el total | A |
| R3-02 | Qué librerías de Aztec, `ethers`, `viem` y Prisma carga el servidor sin que ninguna ruta las pida al arrancar. Pasarlas a carga en el momento | Memoria a los cinco minutos, antes y después | A |
| R3-03 | Un tope de V8 para producción. Hoy no hay, y el contenedor admite 17 GB. Elegirlo con la medida de R3-01 y el doble de margen | Una hora de carga real sin reinicios | A |
| R3-04 | jemalloc en la imagen de Node, si R3-01 dice que hay memoria sin devolver | Antes y después | M |
| R3-05 | **Meta: 350 MB estables, sin empeorar el p95. Es una hipótesis.** Si no se llega, decir qué lo impide | La gráfica de Railway de 24 horas | M |

### Bloque 4 · El cifrado

En este orden: lo que protege a la gente hoy va antes que lo que protegerá mañana.

| # | Qué | Cómo se demuestra | |
|---|---|---|---|
| R4-01 | **Registro de cuentas en la app (W3).** Primero el servidor con `WIRE_LOG_KEY`, después la app con `trustLog` y la llave pública dentro | Con una llave equivocada no entra nadie, y la app lo dice | C |
| R4-02 | **Ningún grupo sin ML-KEM**, ni manera de bajarlo (A4-01) | Tres intentos de bajarlo, rechazados | C |
| R4-03 | **Proveedor** (`libcrux` o `rustcrypto`), decidido antes de que nadie guarde datos (A4-07), y los dos contra los vectores del NIST (A4-06) | Un bit cambiado pone la CI en rojo | A |
| R4-04 | **Señales con su clave aparte:** «escribiendo» y llamadas (A3-01 a A3-04) | Cien mil perdidas, y el siguiente mensaje se abre | C |
| R4-05 | **El silencio del servidor se nota (W7)**, con el latido firmado (A2-04) | La app lo dice en menos de un minuto | A |
| R4-06 | **Cambiar de cifrado sin romper grupos:** `ReInit` en el motor y en el simulador (A4-03). Es lo que permitirá pasar a firmas poscuánticas | 5.000 mundos, cero mensajes perdidos | A |
| R4-07 | **Doble firma de dispositivo**, Ed25519 y ML-DSA-65, escrita y **apagada** (A4-05) | Una sola firma válida no basta | M |

R4-06 y R4-07 no frenan el paso. Si el 5 de enero el Bloque 5 no está escrito, se dejan para después.

### Bloque 5 · Que nadie pierda un mensaje

Es el bloque que más importa. Las filas A1-01 a A1-08 enteras. Las tres que no se negocian:

| # | Qué | Cómo se demuestra | |
|---|---|---|---|
| R5-01 | **La última recogida (A1-01).** La app abre una vez el SDK antiguo, solo para recibir, importa y cierra. Por eso el SDK de XMTP no se puede borrar antes del 1 de febrero | 200 mensajes recibidos con la app cerrada, llegan los 200, una vez y en orden. Sin el cambio, 0 | C |
| R5-02 | **La copia de prueba**, en Railway y contra el motor de Railway, con un iPhone y un Android de verdad | Una semana sin perder un mensaje, contados en los dos lados | C |
| R5-03 | **La vuelta atrás, ensayada.** Pasar, escribir, volver y pasar otra vez | Lo escrito en cada red sigue a la vista | C |

### Bloque 6 · El paso

| # | Qué | Cómo se demuestra | |
|---|---|---|---|
| R6-01 | La tabla del 15 de enero de `DIA_DEL_PASO.md`, contestada con pruebas | Cada «sí» con su orden y su salida. Un «no» crítico para el paso | C |
| R6-02 | Una copia de la base del motor restaurada **en Railway**, y cuánto se tarda | `restore-drill.sh`, y los dispositivos se ponen al día solos | C |
| R6-03 | Alarmas: conectados, rechazados, ocupados, errores de base de datos y memoria. Cada una, disparada a propósito | Llegan al teléfono del operador | A |

### Bloque 7 · Fuera XMTP

| # | Qué | Cuándo | |
|---|---|---|---|
| R7-01 | Apagar `xmtp-backend-staging` y `xmtp-postgres`, con una copia antes. Devuelve el 42 % de la CPU y el 20 % de la memoria | Ya, con el sí del operador. La app de producción no los usa: le falta `NEXT_PUBLIC_XMTP_BACKEND_URL`, y sin ella va por la red de XMTP Labs. Antes hay que quitar lo que apunta a `xmtp.ledgerchat.org`: el flujo `xmtp-door.yml` y la dirección por defecto del agente (`packages/ledgerchat-agent/src/config.js`) | A |
| R7-02 | Fuera Fly.io | Cuando la copia de prueba lleve una semana bien en Railway | A |
| R7-03 | Fuera los paquetes `@xmtp/*`, `lib/xmtp`, sus rutas y sus variables (A7-01 a A7-03), con `check:no-xmtp` obligatorio | 14 días después del paso sin incidentes, y nunca antes del 1 de febrero | C |

---

## 4. Fechas

| Día | Puerta |
|---|---|
| 4-ene | Bloque 1 en verde. El operador crea el motor en Railway |
| 5-ene | Bloque 5 escrito |
| **8-ene** | Copia de prueba en marcha. Más tarde ya no hay una semana de prueba antes del 15 |
| **15-ene** | Se decide con R6-01 |
| 19-ene | El paso. Último día posible: el 26 |
| **1-feb** | XMTP Labs apaga su red. Sin vuelta atrás, y no hay plan B (decisión D1) |

Si algo no cabe, se cae primero R2-04, después el Bloque 3 y después R4-06 y R4-07. Nunca los Bloques 1, 5 y 6.

---

## 5. Cada cambio se mira con cinco preguntas

1. Quien manda en el servidor: ¿qué gana si miente, calla, repite o vuelve atrás?
2. Quien tiene un móvil robado: ¿qué sigue leyendo después de que lo echen?
3. Quien revisa el cifrado: ¿se usa dos veces una clave o un número único?
4. Quien tiene mala cobertura: ¿pierde algo, le sale dos veces, o entiende lo que pasa?
5. Quien mira la privacidad: ¿qué dato nuevo se guarda, dónde y cuánto tiempo?

En las filas C y A las contesta un subagente nuevo, que recibe la especificación y el cambio, pero no tu razonamiento. Después se quita la protección a propósito (`mutants.py`): si ninguna prueba cae, falta una prueba.

---

## 6. Lo que no se hace

- Encender `NEXT_PUBLIC_WIRE` en ledgerchat.org sin el sí del operador.
- Tocar `keys.ts`, `passkey.ts`, la derivación de cuentas o `CUSDC_GATES`.
- Borrar o reescribir la base antigua de nadie.
- Saltar o aflojar una prueba para que pase.
- Escribir en público «auditado», «imposible de hackear», «no depende de nadie», «cuántico» a secas o «el mejor de la historia». Lo que se puede decir: «cifrado de extremo a extremo, con protección poscuántica del contenido, código abierto y sin revisión externa».

---

## 7. Lo que solo puede hacer el operador

| | Qué | Por qué |
|---|---|---|
| O-1 | Quitar `PORTAL_DEPLOYER_KEY` de las variables de la app | Es una clave privada, aunque según su guía solo de la red de pruebas. La app no la usa: solo un guion y un flujo de GitHub |
| O-2 | Revisar el límite duro de uso, hoy en 30 $ | Si se alcanza, Railway apaga **todos** los servicios [D]. Un lanzamiento con éxito podría tirar el chat |
| O-3 | Encender «Wait for CI» en el servicio de la app | Está apagado. El 1 de enero, tres construcciones seguidas fallaron porque `main` no compilaba |
| O-8 | `RAILWAY_DEPLOYMENT_OVERLAP_SECONDS=30` y `RAILWAY_DEPLOYMENT_DRAINING_SECONDS=30` en la app | El despliegue sin cortes está escrito en `railway.toml` y nunca ha funcionado: de 654 despliegues en diciembre, ninguno acabó sus peticiones a tiempo de decirlo |
| O-4 | `STRICT_START=1` | Las ocho variables que exige ya tienen nombre puesto en Railway. Sin esto, si falta una, la app inventa un secreto y cierra la sesión a todos |
| O-5 | Crear el motor y su base en Railway, con la guía de R1-06 | Unos 0,1 GB más: cabe en lo que incluye el plan |
| O-6 | Apagar las dos piezas de XMTP (R7-01) | La app no las usa, y gastan más CPU que ella |
| O-7 | Elegir quién lee el cifrado desde fuera, y pedirle precio y fecha | Es lo único de esta lista que no se puede hacer dentro |
