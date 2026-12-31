# PROMPT · Limpieza a fondo y rendimiento de Ledger Chat

> Escrito el 31-dic-2026 sobre `main` en `0f62099`. Va en `docs/plan/`.
> Programa de varias sesiones. La primera vez léelo entero; después, solo la Parte 3 (reglas), el registro y la fase activa.
> Las cifras salen de un análisis estático del repositorio y de una compilación de producción. Repítelas en F0 antes de fiarte de ellas.
> **Primera pasada hecha el 31-dic-2026:** `docs/cleanup/REGISTRO_LIMPIEZA.md` dice qué lotes están cerrados.

---

## 0. Mensaje de arranque (copiar y pegar en cada sesión)

```text
Sigue docs/plan/PROMPT_LIMPIEZA_Y_RENDIMIENTO.md.
1. Lee CLAUDE.md, la Parte 3 de ese prompt y docs/cleanup/REGISTRO_LIMPIEZA.md (si no existe, créalo con la Parte 9).
2. Mira en qué ventana de calendario estamos (Parte 4) y sigue con el primer lote sin terminar de la fase activa.
3. Trabaja un solo lote: prueba de que está muerto o medición de antes, cambio, controles, PR en borrador.
4. No fusiones, no borres ramas ni tablas y no toques producción. Eso lo hago yo.
Termina con el informe de la Parte 8.
```

---

## 1. Misión

Dejar el repositorio sin nada que sobre y la app claramente más rápida para quien la usa, sin romper un solo flujo.

Son dos trabajos distintos y no se mezclan en el mismo PR:

- **Limpiar** es quitar lo que nadie usa. Hace el proyecto más fácil de leer, revisar y desplegar.
- **Acelerar** es cambiar lo que sí se usa. Es lo que nota la gente.

**Lo que hay que saber antes de empezar:** borrar archivos que ninguna página carga no acelera la app, porque nunca llegaban al navegador. Casi todo el código muerto ya se borró: 89 archivos de la aplicación el 29 de diciembre, y 719 archivos y 92 MB el 31. Lo que queda por ganar está en la Parte 2, en este orden: la imagen de producción, la pantalla del chat y el peso de algunas páginas.

---

## 2. Punto de partida

| Qué | Hoy | Qué significa |
|---|---|---|
| Código al que llega una página, una ruta o el middleware | 1.744 de 1.781 ficheros (98 %) | Queda muy poco código muerto |
| Ficheros que no llama nadie | 5 (1.844 líneas) | Lote F1-A |
| Ficheros a los que solo llegan pruebas | 26 (2.590 líneas) | La mayoría están **apagados, no muertos** (Parte 3.2) |
| `components/terminal/LedgerChatV2.tsx` | 13.856 líneas; eran 11.391 el 3-dic | Un solo componente con 183 `useState`, 132 `useEffect`, 212 `useRef` y 10 `useMemo`. Es el mayor freno al escribir y al cambiar de chat |
| `/scan`, primera descarga | 228,5 KB brotli, y su tope en `perf/budgets.json` es de 653.671 bytes | El tope es viejo: la página podría casi triplicarse sin que la CI avisara. `/nearby` (233 KB) y `/direct` (186 KB) no tienen tope |
| Textos traducidos que ninguna pantalla usa | 886 de 7.914 en cada idioma | El chat baja el diccionario entero la primera vez: 640 a 960 KB sin comprimir |
| `public/landing` | 26 MB: 8,4 de vídeo y 16 de fotogramas | El vídeo no se precarga; los fotogramas sí se bajan al llegar a la sección |
| Imagen de producción | `npm ci` con todo y `COPY --from=builder /app ./`: unos 6,5 GB, medidos el 31-dic para el servidor propio | Hardhat y las herramientas de prueba viajan a producción. La del servidor propio ya pesa 724 MB, con `scripts/selfhost/pack.mjs` |
| `perf/baseline.json` y `perf/bundle.json` | No existen | Nadie puede demostrar todavía que un cambio acelera algo |
| Ramas en GitHub | 993, de las que 561 ya se fusionaron en diciembre | Ruido y riesgo de fusionar algo viejo |
| `.railwayignore` y `.dockerignore` | 100 de 120 y 32 de 42 nombres literales apuntan a archivos que ya no existen | Nadie sabe qué viaja y qué no |
| Modelos de Prisma sin uso directo | 14 de 129 | Lote F4-C, solo con permiso |
| Prompts en `docs/plan` | 50 ficheros, 236.000 palabras | Cada sesión se pierde entre órdenes que se contradicen |

---

## 3. Reglas

### 3.1 Intocable

Vale todo `CLAUDE.md`. Además:

1. No toques `lib/aztec/wallet/keys.ts`, `passkey.ts`, `lib/aztec/keys/derive.ts` ni nada de la derivación de cuentas.
2. No debilites `CUSDC_GATES`, los topes de la beta, exits-only, G7, `ETHEREUM_ACCESS_UNTIL`, ZKPassport en el servidor ni ningún `check:*`.
3. No cambies textos legales (OD-8), `deployments/*.json`, migraciones ya aplicadas ni `prisma/superseded-migrations.json`.
4. No borres, saltes ni suavices una prueba para que algo pase. Una prueba solo se va si se va el código que prueba, en el mismo PR y dicho en su descripción.
5. No reescribas la historia de git ni hagas push forzado. Los informes citan commits.
6. No subas versiones de dependencias en este programa. Aquí solo se quitan o se mueven.
7. Ninguna transacción, ninguna orden contra la base de datos de producción, ningún secreto en pantalla.

### 3.2 Parece muerto y no lo está

Un buscador de código sin uso marcará todo esto. **No se borra:**

| Qué | Por qué sigue |
|---|---|
| `engine/`, `lib/wire/`, `infra/wire/` | El motor propio, apagado. Sustituye a la red de XMTP Labs, que cierra el 1-feb-2027 |
| `lib/xmtp/v8/*`, `lib/xmtp/backend.ts`, `infra/xmtp-backend/`, `@xmtp/browser-sdk-v8` | El plan B si el motor no llega a tiempo |
| `lib/aztec/wallet/root-v2.ts`, `lib/crypto/server-keys.ts` | `docs/ADR/009` |
| `lib/attest/messages.ts`, `lib/g8/*`, `lib/document/master-list.ts`, `lib/aztec/oxide/receive.ts` | Decididos y aún sin conectar (`docs/ADR/006`, G8, documento, Oxide) |
| **El paquete `pg`** | `perf/deps-candidates.json` lo da por herramienta de desarrollo. Es falso: `scripts/railway-pre-deploy.js` lo carga en cada arranque. Si se quita, las migraciones dejan de correr |
| Fotogramas de `public/landing/duo`, pegatinas y regalos | El código compone sus nombres, y hay mensajes ya enviados que los enseñan |
| `archive/standalone-circuits/` | Lo exigen `test/fortification.test.ts` y `test/unit/aztec/artifact-pins.test.ts` |
| `contracts/aztec/*/target/*.json` y `lib/aztec/artifacts/*.json` | La CI los compara con su huella |
| Tablas `DirectMessage` y `PendingChatMessage` | Guardan mensajes en espera. Un documento dijo que sobraban y era falso |
| Stripe y `lib/queues/bullmq.ts` | Pendiente de decisión del operador |
| Los `.txt` y `.json` de verificación en `public/`, las licencias y los avisos | Los leen servicios de fuera, o los exige la ley |

### 3.3 La prueba de que algo está muerto

Nada se borra sin pasar las nueve. Una sola duda y se clasifica como DUDA, no como MUERTO.

1. **Importaciones.** No se llega a él desde `app/`, `middleware.ts`, `instrumentation.ts`, los trabajadores (`*.worker.ts`, `public/*sw.js`) ni las configuraciones.
2. **Nombre.** `git grep` de su nombre, con y sin extensión, en todo el repositorio, también en JSON, YAML, CSS, HTML, `Dockerfile` y `.sh`.
3. **Nombres compuestos.** Ninguna plantilla monta su ruta. Busca su carpeta, no solo su nombre.
4. **Producción.** No lo usan `start.sh`, `Dockerfile`, `railway*.toml`, `fly.toml`, `relay/`, `selfhost/`, `packages/ledgerchat-agent/`, `android/` ni `engine/`.
5. **Interruptores.** No está detrás de una variable apagada. Apagado no es muerto.
6. **Pruebas y CI.** Ninguna prueba ni workflow lo carga o exige que exista.
7. **Evidencia.** No lo citan `SECURITY.md`, `docs/audit/START_HERE.md`, `docs/EVALUATION_DOSSIER.md` ni un ADR. Si lo citan, primero se corrige la cita.
8. **Datos de la gente.** Ningún mensaje, perfil o enlace ya compartido depende de él. Si tenía dirección pública, se redirige (`lib/brand/retired.json`).
9. **Actividad.** Ni un commit en 14 días ni un PR abierto que lo toque.

Clases: **MUERTO** se borra. **APAGADO** se queda con una línea que diga qué lo enciende. **SOLO PRUEBAS** se conecta o se retira con su prueba. **HISTORIA** se archiva. **DUDA** va al operador.

### 3.4 La prueba de que algo es más rápido

Manda `perf/README.md`: hipótesis y umbral escritos **antes** de medir, 15 muestras por lado intercaladas, `scripts/perf/stats.mjs`, y se acepta solo si el intervalo entero supera el umbral. Lo que no mejora se escribe y se revierte. Sin número no hay mejora. Un tamaño en bytes es exacto y no necesita estadística: basta el antes y el después con su comando.

---

## 4. Calendario

Cada fusión en `main` se publica sola. Por eso la fecha manda sobre las ganas.

| Ventana | Cuándo | Qué se puede hacer |
|---|---|---|
| **A** | Hasta que el operador diga que la apertura del 1-ene lleva 48 horas estable | Solo F0 y PR en borrador. **No se propone fusionar nada** |
| **B** | Después de A y hasta que el chat pase al motor propio | F1 a F5. Nada que toque mensajes, XMTP, `lib/wire/` ni `LedgerChatV2.tsx` |
| **C** | Con el motor nuevo siete días estable en producción | F6 y F7 |

Si algo de este programa le quita una hora al paso del 1 de febrero (`docs/wire/DIA_DEL_PASO.md`), se para este programa.

---

## 5. Fases

### F0 · La foto de antes (no se borra nada)

1. Rehaz las cifras de la Parte 2 y corrige las que hayan cambiado.
2. `npm run build` y `node scripts/perf/bundle-budget.mjs --record`: crea `perf/bundle.json`.
3. Pide al operador que lance en Actions el workflow **Perf baseline**. Con su resultado, guarda `perf/baseline.json` y haz la medición A/A para conocer el ruido.
4. Mide la imagen de producción: tamaño total, tamaño de `node_modules`, tiempo de construcción y tiempo desde el arranque hasta que `/api/health` contesta. Guarda los comandos.
5. Crea `scripts/cleanup/reach.mjs`: un grafo de importaciones desde las entradas reales que imprime lo que queda fuera, con `import()`, `require`, `new URL(...)`, `vi.mock` y CSS incluidos. Contrástalo con `knip` lanzado por `npx` con la versión fijada, sin añadirlo a las dependencias.
6. Clasifica cada hallazgo (3.3) en `docs/cleanup/REGISTRO_LIMPIEZA.md`.

**Puerta:** registro completo y línea base guardada. Hasta entonces no se borra nada.

### F1 · Código que no usa nadie

| Lote | Candidatos (pasa las nueve pruebas a cada uno) |
|---|---|
| F1-A | `lib/blockchain/ResilientProvider.ts`, `lib/services/ledger-data.ts`, `lib/wallet/ens.ts`, `app/hl-immersive.css`. Después, `node scripts/env-inventory.mjs` |
| F1-B | `lib/redis/rate-limiter.ts` con `lib/node_infrastructure/tiers.ts` (solo los carga una prueba de caos) y `lib/security/messageEnvelope.ts` (solo su propia prueba) |
| F1-C | `components/liquid-glass/glass-lens.tsx`: nadie lo importa, pero está en `VENDORED.json`. Quítalo de los dos sitios o déjalo |
| F1-D | Scripts que nadie llama: `fix-mojibake.mjs`, `gen-key.ts`, `genesis-deploy.ts` (con su línea en `.github/gitleaks.toml`), `grant-premium.ts`, `seed-academy.ts`, `seed-forum-65.ts`. Las piezas de `scripts/design/preview/` y `scripts/landing/duo-film/` **no** entran: las carga su propio constructor |
| F1-E | Dentro de ficheros vivos: exportaciones que nadie importa y rutas que solo contestan 410 y ya están en `lib/security/retiredRoutes.ts` |

**Dos controles que `SECURITY.md` cita y la app no usa.** La tabla «Properties the code enforces» señala `lib/security/zeroize.ts` y `lib/security/constant-time.ts`, y solo los importan pruebas. La app borra claves con `fill(0)` y compara con `timingSafeEqual` en otros ficheros. No los borres en silencio: haz que el código real los use, o corrige la tabla para que señale el código que de verdad lo hace, con su prueba. Es lo primero que mirará un revisor de fuera.

### F2 · Dependencias e imagen de producción

1. Arregla `scripts/perf/deps-audit.mjs` para que cuente como producción lo que cargan `start.sh`, `scripts/railway-pre-deploy.js`, `scripts/serve.js` y los demás procesos que arrancan en producción. `pg` tiene que salir como `keep`. Añade una prueba con ese caso.
2. Pasa a `devDependencies` lo que solo compila o prueba: Hardhat y sus complementos, `typechain`, `solidity-coverage` y los `@types/*`. Antes comprueba si la construcción instala sin ellas (`--include=dev` en `ci.yml`).
3. Quita, en lotes pequeños, lo que no nombra nadie. Candidatos: `@noir-lang/noirc_abi`, `@noir-lang/noir_js`, `case-sensitive-paths-webpack-plugin` y `copy-webpack-plugin`. `@capacitor/*` depende de la Parte 7. `axios` y `@wagmi/connectors` se quedan hasta demostrar que no sostienen un `override` ni un alias de `next.config.js`.
4. Haz que la imagen final lleve solo lo que arranca. El camino ya existe: `scripts/selfhost/pack.mjs` hace lo mismo para el servidor propio. Falta lo que aquel deja fuera y producción usa: la portada (`public/landing`), `scripts/alpha/purge.mjs`, los scripts que el operador lanza desde Railway, el verificador de ZKPassport (`@aztec/bb.js`) y su carpeta de `HOME`.
5. Rehaz `.railwayignore` y `.dockerignore` con lo que existe hoy.

**Puerta:** la imagen arranca contra un Postgres vacío y contra uno con datos sintéticos, las migraciones corren, `/api/health?strict=1` contesta bien y la verificación local de ZKPassport funciona. **Objetivo:** menos de 1,5 GB.

### F3 · Lo que se descarga una persona

| Lote | Qué | Objetivo |
|---|---|---|
| F3-A | `/scan`, `/nearby` y `/direct`: que la página pinte primero y lo pesado llegue después. Y un tope para cada una con lo que pesan de verdad | ≤ 170.000 bytes brotli |
| F3-B | `/connect`, por debajo del tope con margen. En `0e400c3` lo cumple | ≤ 133.200 bytes |
| F3-C | Portada en el móvil: cuántos bytes baja quien no llega a la sección de los dos teléfonos, y quien llega. Menos fotogramas o mejor comprimidos, sin que se note en una comparación a ciegas | Se fija con F0 |
| F3-D | CSS: `app/layout.tsx` carga siete hojas en todas las páginas. Lleva a su pantalla lo que solo usa una | Medir antes y después |
| F3-E | `/chat`: que el SDK de Aztec siga fuera de la primera descarga y que nada nuevo entre en ella | ≤ 130.774 bytes |
| F3-F | Temporizadores y avisos que siguen vivos con la pestaña oculta o tras cerrar una pantalla (`perf/inventory.json`, regenerado) | Memoria estable tras abrir y cerrar 50 chats |

Baja el número en `perf/budgets.json` en el mismo PR. Un tope que no baja no protege lo ganado.

### F4 · Servidor y base de datos

- **F4-A · Consultas.** Revisa los 115 `findMany` de `app/` y `lib/`: sin `take`, sin `select`, dentro de un bucle o con un filtro sin índice. Empieza por las rutas que cada app abierta repite. Mide con datos sintéticos y `EXPLAIN (ANALYZE, BUFFERS)`.
- **F4-B · Datos que caducan.** Comprueba que la limpieza de `lib/ops/retention.ts` corre de verdad en producción y no solo cuenta (`lib/ops/jobs.ts`). El operador confirma la variable.
- **F4-C · Tablas.** Candidatas: `GoldRegistryAudit`, `EcosystemWarRoomData`, `IntelItem`, `EntityLabel`, `NeuralAgentConfig`, `PrivacyDonation`, `SocialRecovery`, `GlobalLedgerEvent`, `SystemAuditLog`, `ForumTag`, `BetaTelemetry`, `ProvenanceEvent`, `ZkNullifier` y `AztecQuest`. Quitarlas ordena, pero no acelera. Sigue `docs/db/unused-models.md` y `docs/runbooks/rollback.md`: el operador cuenta las filas, se exporta, y va una tabla por migración con su línea `-- contract:`.

### F5 · Documentos y ramas

1. **Prompts.** De los 50 de `docs/plan`, deja vivos los que tengan trabajo abierto. El resto va a `docs/archive/prompts/` con una línea que diga cómo acabó. Al menos 20 están citados desde código, pruebas o CI: corrige la cita en el mismo PR.
2. **Un solo índice.** `docs/plan/README.md`: qué manda hoy, quién lo lleva y qué está cerrado.
3. **Documentos falsos.** `docs/cleanup/native-apps.md` habla de una carpeta `ios/` y de Fastlane que no existen; `docs/cleanup/k8s-decision.md`, de unos manifiestos `k8s/` que tampoco. Corrígelos o quítalos.
4. **Historia.** `docs/verification-logs/` y `docs/archive/legacy_*`: aplica las nueve pruebas y propone. Los informes `VERIFICATION_*` se quedan: son evidencia.
5. **`EXECUTION_LEDGER.md`** (464 KB): lo anterior a diciembre, a `docs/archive/`, con un enlace.
6. **Ramas.** Prepara la lista, no la ejecutes:

```bash
git fetch origin --prune
git branch -r --merged origin/main | sed 's# *origin/##' | grep -vE '^(HEAD|main)' > /tmp/ramas-fusionadas.txt
```

Quita de la lista las que tengan un PR abierto, las que use Railway, fly.io o un workflow, y las que tengan commits de los últimos 14 días. Entrégala con el número y espera el sí.

### F6 · La pantalla del chat (ventana C)

Es la mejora más grande que queda y la más delicada. Sigue el orden de `docs/audit/VERIFICATION_2026-12-29.md`: funciones puras, hojas y ventanas, lista de chats, cabecera, caja de escribir, llamadas, avisos y presencia, y mensajería al final. Un paso por PR.

- Antes de mover nada, escribe pruebas de cómo se comporta hoy esa pieza.
- Mover no es cambiar: el PR que extrae no arregla ni rediseña.
- Virtualiza la lista de chats y el hilo largo con `@tanstack/react-virtual`, que ya está en el proyecto.
- Quien escribe no puede redibujar la lista, y un mensaje que llega no puede redibujar la caja de escribir.
- **Objetivos:** 70 % menos de redibujados al escribir 20 caracteres (`perf/README.md`, fase 1), INP ≤ 200 ms en un móvil con la CPU a un cuarto, y `LedgerChatV2.tsx` por debajo de 3.000 líneas al terminar.
- En cada PR baja el tope de `test/unit/ops/debt-goes-down.test.ts`.

### F7 · Retirar XMTP (ventana C)

Será el mayor borrado de todos: dos versiones del SDK, `lib/xmtp/`, su servidor, sus workflows y sus documentos. Solo cuando se cumplan las tres: el motor propio lleva siete días estable, el operador descarta volver atrás, y ya no queda gente con mensajes antiguos por traer, porque el lector del historial los necesita. Primero se apaga, luego se espera, y al final se borra.

### F8 · Que no vuelva

1. `scripts/cleanup/reach.mjs --check` en la CI: falla si aparece un fichero de la app al que no llega nadie y que no esté en una lista corta con su motivo.
2. Una prueba que falle si `.railwayignore` o `.dockerignore` nombran algo que no existe.
3. Los topes de `perf/budgets.json` y de `debt-goes-down.test.ts`, en los valores nuevos.
4. Propuesta para el operador: que GitHub borre cada rama al fusionarla.

---

## 6. Cada lote, siempre igual

1. **Rama** desde `main` recién traído. Mientras no esté acabada, no la subas con un nombre `claude/*`: dos ramas a medias se fusionaron así en diciembre.
2. **Comprueba** que ningún PR abierto toca los mismos ficheros. Trabajan varias sesiones a la vez.
3. **Un tema por PR**, que se revise en diez minutos y se pueda revertir solo.
4. **Controles**, con la salida resumida. En Windows, desde PowerShell (`CLAUDE.md` §4).

```bash
npx tsc --noEmit
npm run lint
npx vitest run --reporter=dot
npm run check:patterns
npm run check:copy
npm run check:brand
npm run check:artifacts
node scripts/env-inventory.mjs --check
npm run build
node scripts/perf/bundle-budget.mjs --check
```

5. **Prueba en pantalla** lo que el lote pueda tocar: entrar, escribir, recibir, llamar, abrir la wallet y salir, a 390 px y en escritorio.
6. **Compara el número de pruebas** con el de antes. Si baja, la descripción dice cuáles y por qué.
7. **PR en borrador** con: qué se quita o cambia, la prueba, el número antes y después, el riesgo y cómo volver atrás.
8. **Después de que el operador fusione:** `node scripts/ops/smoke.mjs https://ledgerchat.org <commit>`. Si algo falla, `docs/runbooks/rollback.md`.

**Para y pregunta si:** un control falla y no sabes por qué; el arreglo pide tocar algo de 3.1; un borrado cambia lo que alguien ve; o una medida sale peor.

---

## 7. Decisiones del operador

Prepara cada una con tu recomendación en una línea y sigue con otra cosa mientras tanto.

| | Decisión | Qué necesita |
|---|---|---|
| L-1 | Borrar las ramas ya fusionadas | La lista revisada de F5 |
| L-2 | Qué tablas se retiran | Cuántas filas tiene cada una en producción |
| L-3 | `@capacitor/*`: quitarlo hasta que empiece la app de iPhone | Un sí |
| L-4 | Stripe y las colas de suscripciones: se quedan o se van | Si habrá plan de pago |
| L-5 | Qué prompts siguen vivos | La lista de F5 |
| L-6 | Calidad de los fotogramas de la portada | Dos versiones para comparar |

---

## 8. Informe al terminar cada sesión

Una pantalla como mucho, en español y sin adjetivos:

1. **Qué cambia para la gente.** Si nada, dilo.
2. **Tabla:** qué, antes, después, comando que lo demuestra.
3. **Borrado:** cuántos ficheros y líneas, y la lista.
4. **Lo que parecía muerto y no lo estaba.**
5. **Sin verificar.** Un móvil de verdad casi siempre va aquí.
6. **Decisiones que esperan al operador.**

«Más rápido», «limpio» o «listo» solo se escriben con un número o un comando al lado.

---

## 9. Plantilla de `docs/cleanup/REGISTRO_LIMPIEZA.md`

```markdown
# Registro de limpieza y rendimiento
Ventana actual: A | B | C · Fase activa: F_ · Último commit revisado:

| Lote | Qué | Clase o métrica | Antes | Después | PR | Estado |
|---|---|---|---|---|---|---|

## No se toca, y por qué
| Fichero | Prueba que falló (3.3) | Motivo |
|---|---|---|

## Dudas para el operador
| Id | Pregunta | Recomendación |
|---|---|---|
```

---

## 10. Terminado significa

- [ ] Ningún fichero de la app queda fuera del grafo sin un motivo escrito, y la CI lo vigila.
- [ ] Todas las páginas por debajo de 170.000 bytes y dentro de su tope, con los topes bajados.
- [ ] La imagen de producción no lleva herramientas de desarrollo, y consta cuánto pesaba y cuánto pesa.
- [ ] Existen `perf/baseline.json` y `perf/bundle.json`, y cada mejora tiene su experimento.
- [ ] `SECURITY.md` solo cita código que la app ejecuta.
- [ ] `docs/plan/README.md` dice qué manda hoy, y lo cerrado está archivado.
- [ ] Ventana C: `LedgerChatV2.tsx` por debajo de 3.000 líneas y 70 % menos de redibujados al escribir.
- [ ] Ninguna prueba de código vivo se ha quitado, saltado ni suavizado.
