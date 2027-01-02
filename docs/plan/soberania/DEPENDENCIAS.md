# De quién depende Ledger Chat

Lo escribe `node scripts/soberania/dependencias.mjs` leyendo el código. **No lo edites a mano:** quién es cada uno y su nivel están en `lib/privacy/outside.json`.

| Nivel | Si esa empresa desaparece esta noche |
|---|---|
| N0 | No pasa nada |
| N1 | El chat sigue. Se pierde un extra |
| N2 | Se sustituye en menos de una hora, con un ensayo hecho |
| N3 | No hay otro, o nadie lo ha ensayado |

## A quién nombra el código

N3: 4 · N2: 1 · N1: 9 · N0: 5

| Quién | Para qué | Quién le pregunta | Nivel | En su lugar | Dónde |
|---|---|---|---|---|---|
| Ledger Chat | Nuestra web y nuestro relay | Sola, con el chat abierto | Nuestro |  | `app/api/bridge/generate/route.ts`, `app/api/gifts/meta/[id]/route.ts`, `app/api/link-preview/picture/route.ts` y 35 más |
| Cloudflare | La dirección de red de un dispositivo antes de una llamada, las llamadas que no pueden ir directas y las de grupo | Al usar esa función | N1 | relay/coturn, con NEXT_PUBLIC_STUN_URLS y TURN_URLS; relay/sfu para las de grupo, con CALL_SFU_URL (B2-04) | `app/api/calls/ice/route.ts`, `lib/calls/media.ts`, `lib/calls/sfu/server.ts` |
| Cloudflare R2 | Los archivos cifrados que la gente se manda | Al usar esa función | N3 | Cualquier almacén que hable S3 (B3-01 y B3-02) | `lib/storage/r2.ts` |
| Railway | La puerta de la base de datos desde fuera de su red | Nuestro servidor | N3 | selfhost/, con su propia base de datos. Sin ensayar con una copia de producción (B7-01) | `lib/prisma.ts` |
| XMTP Labs | Con el motor propio encendido, recoger lo que le quedaba por llegar a cada persona (lib/wire/import/collect.ts). Solo pregunta, y desde el 1 de febrero de 2027 ya no. Además, un enlace. Su red, que hoy lleva los mensajes, está en la otra tabla | Sola, con el chat abierto | N1 |  | `lib/constants/links.ts`, `lib/wire/client.ts`, `lib/wire/import/collect.ts` y 1 más |
| Twilio | El SMS que avisa al operador de un ticket. Recibe su número y la referencia del ticket, nada de la persona | Nuestro servidor | N1 | El aviso de la propia app, que sale a la vez (lib/support/alert.ts) | `lib/ops/sms.ts` |
| GIPHY | Buscar un GIF. Las imágenes se cargan de media*.giphy.com en el navegador de quien ve el mensaje | Sola, con el chat abierto | N1 | Nadie: GIPHY prohíbe pasar sus imágenes por un servidor propio | `app/api/gifs/route.ts` |
| Anthropic | Ledger Chat Agent, con la clave de quien lo usa | Al usar esa función | N1 |  | `lib/assistant/config.ts` |
| GitHub | Enlaces al código y las cifras de la página pública | Nuestro servidor | N1 |  | `app/api/stats/live/route.ts`, `app/layout.tsx`, `components/chat/settings/AboutPanel.tsx` y 7 más |
| Aztec | Los pagos privados | Al usar esa función | N3 | Nadie: un pago en Aztec necesita Aztec. El chat no | `app/record/page.tsx`, `components/zk/NemiDexPanel.tsx`, `lib/aztec/client.ts` y 4 más |
| Ethereum, por servidores públicos | Añadir dinero a la wallet privada, y cuentas antiguas de wallet | Al usar esa función | N2 | Otro servidor de la misma red, o uno propio (B9-03) | `app/api/internal/etherscan/route.ts`, `app/api/webhooks/ledger-transfers/route.ts`, `config/appkit.tsx` y 6 más |
| ZKPassport | El sello de persona verificada | Al usar esa función | N3 | docs/ADR/008-documento-propio.md, escrito y apagado. El chat no lo necesita | `components/connect/PersonhoodVerify.tsx` |
| Wallets de otros | Abrir la wallet que la persona ya tiene | Si la persona abre el enlace | N1 | Una llave de acceso | `components/landing/ConnectPage.tsx`, `lib/auth/wallet-links.ts`, `lib/aztec/fund-links.ts` y 1 más |
| Sumsub | Verificación de un producto anterior. Su ruta solo contesta a una llamada firmada por ellos | Nuestro servidor | N0 |  | `lib/identity/sumsub-provider.ts` |
| Servidores de otras cadenas | Cadenas de productos anteriores. El chat no pregunta a ninguna, y a casi todo ese código no lo llama nadie (B9-02) | Nuestro servidor | N0 |  | `config/appkit.tsx`, `lib/blockchain/rpc-relayer.ts`, `lib/gifts/config.ts` y 3 más |
| MoonPay | Firmar una compra con tarjeta de un producto anterior. Ninguna pantalla llama a esa ruta | Nuestro servidor | N0 |  | `app/api/internal/moonpay/sign/route.ts` |
| Precios | Cuánto vale un saldo en una moneda | Nuestro servidor | N1 |  | `lib/blockchain/PriceService.ts`, `lib/priceHelper.ts`, `lib/wallet/tokens.ts` |
| Sitios donde compartir | Compartir un enlace cuando la persona lo pide | Si la persona abre el enlace | N1 |  | `lib/constants/links.ts`, `lib/guess/share.ts` |
| Fuentes y autoridades | Enlaces en lo que la app explica | Si la persona abre el enlace | N0 |  | `lib/constants/legalEntity.ts`, `lib/security/bn254.ts` |

## Lo que sostiene la app y no se ve en el código

N3: 10 · N2: 0 · N1: 2 · N0: 0

| Quién | Para qué | Nivel | En su lugar |
|---|---|---|---|
| XMTP Labs | Su red lleva todos los mensajes directos. Cierra el 1 de febrero de 2027 | N3 | El motor propio (Ledger-Chat-Wire, docs/wire/DIA_DEL_PASO.md) |
| Railway | La app, su base de datos, Redis y, desde el 2 de enero de 2027, el servidor del motor propio | N3 | selfhost/ en cualquier máquina. Sin ensayar con una copia de producción (B7-01) |
| Cloudflare | La puerta de ledgerchat.org (nombres y TLS) y el almacén de archivos cifrados (R2) | N3 | selfhost/door, y cualquier almacén que hable S3 (B3-01 y B3-03) |
| fly.io | El primer servidor del motor propio, hasta que el de Railway lleve una semana bien | N3 | infra/wire de Ledger-Chat-Wire en otra máquina (A8-01) |
| GitHub | El código, sus comprobaciones y las imágenes | N3 | Un espejo, y las comprobaciones en cualquier máquina (B8-02 y B8-03) |
| npm, crates.io y Docker Hub | Construir la app | N3 | Un almacén propio con sus huellas (B8-01) |
| Resend | Los correos que la gente pide, los que escribe a help@ledgerchat.org y su respuesta, y una de las dos alarmas | N1 |  |
| Reown | Entrar con una wallet. Una cuenta con llave de acceso no lo carga nunca (test/unit/privacy/chat-outside-servers.dom.test.ts) | N1 | Una llave de acceso |
| Google, Apple, Mozilla y Microsoft | Despertar un móvil con la app cerrada | N3 | En Android, una conexión propia (B5-01). En un iPhone, solo puede Apple |
| human.tech | Emite cUSDC y lleva su puente | N3 | Nadie. El chat no lo necesita |
| El registrador de ledgerchat.org | Las llaves de acceso de toda la gente pertenecen a ese nombre | N3 | Nadie: se protege, no se sustituye (B7-05) |
| El operador | Una sola persona tiene todas las llaves | N3 | Una segunda persona y la carpeta de emergencia (B7-03 y B7-06) |
