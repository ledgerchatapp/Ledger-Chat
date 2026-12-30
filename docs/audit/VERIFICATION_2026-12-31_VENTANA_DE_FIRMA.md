# Verificación, 31 de diciembre de 2026: la ventana de la wallet que tapaba la private wallet

Pedido por el operador el 30 de diciembre, con una captura de su iPhone. Revisión interna. Sin transacciones, sin tocar claves ni derivación de cuentas.

## Qué pasaba

Al abrir la private wallet en un teléfono salía encima «Ledger Chat needs to connect to your wallet». No servían ni X, ni «Cancel», ni «Sign».

Con el inicio de sesión de un toque (`NEXT_PUBLIC_ONE_CLICK_AUTH=true`), la biblioteca de Reown comprueba por su cuenta, en cualquier página, que quien tiene una wallet conectada ha firmado. La private wallet arranca esa biblioteca. A una persona que ya había entrado le bastaba para verla:

- tener la wallet en otra red que el día que firmó (firmó en Ethereum y ahora está en Base);
- o que la sesión no se pudiera leer en ese momento.

Y no se cerraba porque, mientras la firma es «obligatoria», la X solo la agita; «Sign» espera a una app que nadie ha abierto; y «Cancel» espera a que la wallet confirme que se ha desconectado. Si lo confirmaba, además cerraba la sesión de Ledger Chat.

## Qué cambia

| Dónde | Ahora |
|---|---|
| `lib/wallet/signInWindow.ts` (nuevo) y `config/appkit-window.ts` | La firma se pide solo en `/connect`. En el resto, una wallet conectada no abre ni cierra ninguna sesión |
| La misma | X y «Cancel» cierran al momento. A la wallet se le da segundo y medio para desconectarse; después se la suelta |
| La misma | Una firma que falla más tarde no vuelve a abrir la ventana |
| `components/landing/ConnectPage.tsx` | Quien cierra la ventana vuelve a las formas de entrar; antes esperaba dos minutos |
| `app/globals.css` | Los botones de esa ventana salían en Times |
| `app/api/webhooks/stripe/route.ts` | Con el secreto vacío no acepta nada. Antes, un secreto vacío (no uno ausente) dejaba pasar una firma que cualquiera puede hacer |
| `lib/security/retiredRoutes.ts` | 410 en `/api/aztec/identity-status` (ofrecía un airdrop que no existe), `/api/wallet/address-book` y `/api/user/pnl`. Nada las llamaba |

## Qué se ha comprobado

| Qué | Cómo | Resultado |
|---|---|---|
| El fallo, antes | Chrome 159 como iPhone, los ficheros de verdad (`config/appkit*.ts`) y una wallet que no contesta | Sale en `/chat` con la wallet en Base y con la sesión ilegible. X, «Sign» y «Cancel»: sigue abierta |
| El arreglo | La misma prueba | En `/chat` no sale en ninguno de los cuatro casos. En `/connect` sale cuando debe, y X y «Cancel» la cierran en menos de 0,1 s |
| Una negativa de la wallet después de cancelar | La misma prueba, con cuatro segundos de retraso | No vuelve a abrirse. Al pedirla otra vez, se abre |
| Que no vuelva | `test/unit/wallet/sign-in-window.dom.test.ts`, con el código de la propia biblioteca | Pasa |
| Quién puede leer o cambiar lo de otra persona | `scripts/audit/matriz-autorizacion.mjs`: la app compilada, Postgres 16 y Redis | Nadie lee ni cambia nada de Ana: ni un desconocido, ni una cuenta suspendida, ni quien no ha entrado |
| Las páginas públicas, como iPhone | 263 páginas siguiendo enlaces, en los cinco idiomas | Sin enlaces rotos, sin errores de JavaScript, sin desbordes. La política de seguridad bloquea la medición que intenta poner la biblioteca de Coinbase: es lo que debe hacer |
| Quince pantallas con sesión, teléfono y ordenador | Lo mismo, con una cuenta de prueba | Sin errores de JavaScript |
| La suite entera | `vitest run`, sobre `55fa65a7` más este cambio | 9.190 pasan. Un test miraba el texto viejo y está al día; otros seis ficheros necesitan el motor de Prisma, que aquí no se puede descargar, y pasan con otro conector |
| Paquetes con fallos conocidos | `npm audit` | 0 |
| Secretos | En los ficheros del repositorio y en el código que llega al navegador | Ninguno |

## Sin verificar

- **Un iPhone de verdad con MetaMask.** La wallet de la prueba es un doble que no contesta.
- La private wallet con saldo: el laboratorio no llega a los nodos de Aztec.
- Los secretos en el historial antiguo de git: se miró el árbol de hoy, no los commits anteriores.
- Qué valores hay en Railway. Que el inicio de un toque está encendido se deduce de la captura: sin él, esa ventana no existe, y el panel de Reown tiene apagada la otra función que la saca.
