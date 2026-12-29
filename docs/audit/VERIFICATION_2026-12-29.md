# Verificación, 29 de diciembre de 2026: el repositorio, listo para que lo lea alguien de fuera

Pedida por el operador. Revisión interna; no sustituye a una externa, y `"audit"` sigue en `null`. Sin transacciones, sin tocar producción, ni claves, ni la derivación de cuentas, ni textos legales, ni `engine/` y `lib/wire/`.

## Qué cambia

| Antes | Ahora | Cómo se comprueba |
|---|---|---|
| Diez paquetes GPL en `package-lock.json`, traídos por `snarkjs`, que nadie usaba | Ninguno. 306 paquetes menos y ninguno de los que quedan cambia de versión | `node scripts/license-gate.mjs` |
| Una licencia nueva entraba sin que nadie la leyera | La CI se para. 41 decisiones escritas, una por cada paquete que no es de licencia libre corriente | `test/unit/security/license-gate.test.ts` le planta una GPL, una AGPL, una SSPL, una BUSL y una desconocida |
| El SDK de MetaMask, de uso no comercial, podía acabar en la web por una dependencia | Se sustituye por un módulo vacío: ninguna pantalla lo usaba | `next.config.js`; no aparece en `.next/static` |
| Una publicación seguía adelante con errores de tipos o de lint | No termina | `next.config.js`, `Dockerfile`, `test/unit/ops/debt-goes-down.test.ts` |
| Tres rutas con una firma que Next.js rechaza, tapadas por lo anterior | Arregladas (`calls/ice`, `health`, `welcome-queue`) | `npm run build` |
| Cuatro rutas pedían tablas y columnas que no existen: fallaban siempre | Retiradas; contestan 410 | `lib/security/retiredRoutes.ts` |
| Quien guardaba su perfil por primera vez sin nombre de usuario perdía sus preferencias | Se guardan. Un `null` en una columna que no lo admite hacía fallar todo el guardado | `app/api/user/profile/route.ts`, `debt-goes-down.test.ts` |
| 161 `prisma as any`, 2 `@ts-nocheck`, 10 `@ts-ignore` | 7, 0 y 1 | La misma prueba no deja que suban |
| 89 archivos de la aplicación, casi todos de productos anteriores: 4 son las rutas de arriba; al resto no llegaba ninguna pantalla, o viajaba sin mostrarse | Borrados. Uno decía «Backed By» y «Bank-grade security»; otro devolvía una frase secreta inventada; otro afirmaba una colaboración con Aztec que no existe | `git show --stat` |
| Dieciséis archivos de pruebas comprobaban un modelo escrito dentro de la propia prueba, y varios documentos los citaban como evidencia | Están en `test/models`, con un cartel que lo dice. Otra prueba impide que entren más | `test/unit/ops/tests-load-the-app.test.ts` |
| Un script escribía «IMPENETRABLE, MATHEMATICALLY PROVEN» sin cargar nada del proyecto, y otro «CERTIFIED FOR PRODUCTION» | Borrados, con otros tres iguales | |
| `CONTRIBUTING.md` y `docs/TESTING.md` mandaban ejecutar siete pruebas que no existen y daban por verificado el cifrado de los mensajes | Escritos de nuevo | Cada ruta y cada comando que nombran existe |
| La comprobación «la web sigue a main» daba por no publicada una versión publicada cuando GitHub contestaba 403 | Lo dice y vuelve a preguntar | `test/unit/ops/behind.test.ts` |

## Las pruebas bajan de número, y es lo correcto

Ayer pasaban 8.892. Hoy pasan 8.469, no falla ninguna y se saltan las mismas 84. Se han borrado diez archivos de `test/`, con 429 pruebas de esas:

| Archivo | Pruebas | Qué probaba |
|---|---|---|
| `portfolio-onchain.test.ts` | 205 | Nada del proyecto: no cargaba ningún archivo suyo |
| `portfolio-e2e.test.ts` | 204 | Un comparador de carteras; de la aplicación solo leía una lista de redes |
| `zscore-engine.property.test.ts` | 9 | Nada del proyecto: un motor de puntuación escrito en la propia prueba |
| `portfolio-core`, `no-zero-price-services`, `AnalyticsService` | 11 | Servicios de carteras y precios, borrados con ellas |
| `qd-stress`, `qd-economy.security`, `forensic_verification`, `test-api` | 0 | La batería no los ejecutaba |

También salen las de las cuatro rutas retiradas y entran las nuevas de este trabajo. Ninguna prueba de código que siga en la aplicación se ha quitado, saltado ni suavizado.

Un tropiezo, por si se repite: `jsdom` no estaba declarado y llegaba con un paquete que se quitó. Sin él no arrancaban 62 archivos de pruebas de pantalla, y el resumen de Vitest los daba por ausentes, no por fallidos. Ahora está en `package.json` con la misma versión.

## La memoria de la publicación

Con los tipos y el lint dentro de `next build`, el pico pasa de 5.129 a 8.928 MB (memoria proporcional, sumando los procesos, cada 3 segundos). Un servidor pequeño no lo aguanta y se habrían parado los despliegues. Por eso, en la imagen van justo después, en el mismo paso: el pico se queda en 5.127 MB y son 305 segundos en total. Si fallan, no se publica nada y sigue la versión anterior. Se midió con los mismos pasos y los mismos archivos que la imagen, sin Docker.

## Desde cero, como lo haría un revisor

Un clon nuevo de esta rama, sin nada de antes: `npm ci` (60 segundos), `npx prisma generate` y `npm run build`, con los tipos y el lint dentro, terminan bien (276 segundos), y el SDK de MetaMask no aparece en lo que recibe el navegador. En otro clon, con los comandos exactos de `docs/REVIEWERS.md`, pasan los tipos y las 8.469 pruebas. En GitHub pasan además la compilación de producción con el presupuesto de peso de sus páginas y las pruebas de los contratos (Hardhat).

## Ensayo: diez preguntas de quien no se fía

1. **¿Puede vuestro servidor leer los mensajes?** Los directos, los grupos y las comunidades privadas, no: el camino que pasaba por él está cerrado (`app/api/chat/queue/route.ts:88`, contesta 410). Lo que sí ve, entero: `lib/privacy/server-sees.ts:54`.
2. **¿Qué impide que cambiéis la dirección de quien cobra?** Una prueba firmada con las claves de esa dirección, para esa persona y esa red: `lib/aztec/peer-binding.ts:152`.
3. **¿Quién hace cumplir los 100 cUSDC?** Nuestra app, no el contrato: `lib/aztec/wallet/client.ts:1704` el tope y `:1665` la pertenencia a la beta, que se pregunta al servidor. Quien use otro programa no está obligado. Ahora lo dice `docs/REVIEWERS.md`.
4. **¿Se puede repetir una firma para entrar?** No: cada valor se gasta una vez en Redis y otra en memoria (`app/api/siwe/verify/route.ts:75` y `:89`). Si Redis no contesta, queda solo la memoria de esa copia del servidor: con varias copias, la misma firma podría entrar una vez en cada una durante ese rato.
5. **¿Una cabecera falsa cambia quién soy?** No: la identidad sale de la sesión (`lib/security/requireWallet.ts:36`).
6. **¿Quién comprueba el pasaporte?** Nuestro servidor; si no puede, lo pide al de ZKPassport (`lib/personhood/verify.ts:95` y `:101`). En ese caso se confía en ellos.
7. **¿Depende el dinero de una curva insegura?** Sí, de BN254: `lib/security/bn254.ts:58`, capa por capa.
8. **¿Están cifrados los mensajes en mi navegador?** No, con el SDK de hoy: `docs/security/XMTP_DB_KEY.md`.
9. **¿Qué pasa el 1 de febrero?** Se apaga la red que lleva todos los mensajes. El motor propio está escrito y apagado (`Dockerfile:99`); no lo ha probado un móvil con registro ni lo ha leído nadie de fuera.
10. **¿Quién ha escrito esto?** Un asistente de ingeniería, dirigido y revisado por el operador. Se ve en la historia de git. `docs/REVIEWERS.md` lo dice de las revisiones internas.

## El archivo de 13.926 líneas

`components/terminal/LedgerChatV2.tsx` es casi todo un solo componente, con 84 estados y 125 efectos. No se ha repartido hoy: antes del 1 de febrero se tocaría lo mismo que el cambio de motor. Una prueba impide que crezca. El orden propuesto, cada paso en su PR y con la matriz de flujos antes y después:

1. Las funciones puras de arriba (vista previa, lectura de mensajes, señales) a `lib/chat/`.
2. Las hojas y ventanas, con su estado, a un solo componente que las monte.
3. La lista de chats, con su búsqueda y sus filtros.
4. La cabecera de la conversación y sus menús.
5. La caja de escribir, con adjuntos, voz y borradores.
6. Los efectos de llamadas, a un gancho.
7. Los de avisos y presencia, a otro.
8. Los de XMTP, al final, cuando el motor nuevo esté decidido.

## Declarado por el operador, sin archivar

El 29 de diciembre el operador dice que ha comprobado y aprobado la prueba con dos móviles y el pago entre dos personas. Consta en `docs/play/HOJA_DOS_MOVILES.md` y en `docs/alpha/R8_LEVEL2_RECORD.md`. Los documentos públicos no lo afirman todavía: `PROTOCOLO_MAESTRO.md` §12 pide las pruebas archivadas.

## Sin verificar

- La imagen con Docker de verdad y en Railway; un móvil; la web después de publicar esto.
- El permiso de varias imágenes, animaciones y vídeos: `ORIGEN_DE_MEDIOS_2026-12-29.md`.
- Las colas de `lib/queues/bullmq.ts`, que escriben un `null` donde la base no lo admite. Son de suscripciones que no se venden: el operador decide si Stripe se queda.
