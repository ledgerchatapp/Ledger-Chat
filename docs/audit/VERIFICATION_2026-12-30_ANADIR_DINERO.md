# Añadir dinero en la wallet privada: de Revolut a cUSDC (30-12-2026)

Revisión interna, hecha por quien lo programó. No es una auditoría externa. Sobre `8d95302aa`, rama `claude/anadir-dinero`.
Cómo funciona y cómo se enciende: `docs/payments/ADD_MONEY.md`. **Está apagado.** No se ha enviado ninguna transacción real.

## Lo comprobado

| Afirmación | Evidencia |
|---|---|
| El depósito funciona con el contrato de Shield | `deposit.test.ts`: bytecode del portal publicado en `@human.tech/clean.sdk` 0.3.0, en una Ethereum local. Sale el importe exacto y la aprobación queda a cero |
| Lo que emite el portal se cobra en Aztec | `claim.test.ts`: máquina virtual pública de Aztec 6.0.0, con la clase exacta de cUSDC. Paga una vez, solo a esa cuenta y solo el importe después de la comisión |
| El mensaje que calculamos es el de la red real | `mainnet.test.ts`: coincide con tres depósitos públicos hechos en mainnet. Con otro portal, puente, red o versión, no coincide |
| El portal está abierto y cobra el 0,5 % | Último depósito visto: 26-12-2026, bloque 26712124. En `0xb937c071…`: 22.500 de 4.500.000 |
| El puente de Shield en Aztec tiene la clase fijada | aztecscan.xyz, leído el 30-12-2026: `0x28fe903c…fefd3`, versión 1, 70 llamadas públicas |
| **Los contratos reales son los fijados y responden** | Preguntado desde un navegador en ledgerchat.org, solo lectura, bloque 26741797 y nodo de Aztec 6.2.0: token, puente, versión e Inbox del portal, abierto, 0,25 USDC por 50. La clase del puente es la fijada, y a un cobro inexistente responde con la aserción esperada (`0xea4a236c8c4d5693`, función `0xf858ba0c`) |
| Las pruebas detectan fallos | 21 defectos puestos a propósito en el código, uno a uno: los 21 hacen fallar las pruebas |
| El QR se lee | `jsqr`, el lector de la app, sobre la captura en tamaño móvil: la dirección exacta |
| No empeora lo que había | La batería completa: los fallos que quedan (15 archivos) son los mismos en `main` en la misma máquina, donde no se pudo generar el cliente de Prisma. Errores de tipos: 539 antes y 539 después, por lo mismo |

## Lo que se encontró y se corrigió al revisarlo

- Dos pestañas podían hacer un depósito cada una mientras la wallet pedía la aprobación.
- Si Ethereum reordenaba sus últimos bloques, el depósito se quedaba «en camino» para siempre y no dejaba hacer otro.
- Un servidor de Ethereum deshonesto podía romper el registro de este dispositivo con una comisión imposible.
- La reserva de gas para el último paso era corta: el cobro gasta 1,18 M y se reservaban 2 M para todo. Ahora son 3 M.
- Al salir de la beta con la wallet abierta, la pantalla fallaba en vez de avisar.
- La pantalla abría la ventana de wallets de un modo que solo existe con Oxide encendido: en ledgerchat.org se habría roto al abrirla.
- Apagar la función dejaba sin terminar los depósitos en camino. Ahora existe `finish`: no entra ninguno nuevo y los que hay se terminan.

- **Desde el navegador, Shield no deja leer sus respuestas a ledgerchat.org.** El botón no habría funcionado nunca. Ahora las cuatro
  preguntas pasan por nuestro servidor (`app/api/beta/add-money`), que no guarda nada.

## No verificado

- Si Shield acepta el inicio de sesión de una página de ledgerchat.org y da su permiso. Su nonce responde, con la forma esperada. Lo demás
  necesita la firma de una persona, y no se ha pedido ninguna.
- Un depósito real de principio a fin. Falta el primero, con pocos USDC y aprobado por el operador.
- Un teléfono real, y las wallets de Ethereum una a una.
- `docs/payments/CUSDC_INTEGRATION.md` y la página de Shield dan un Bridged FPC (`0x0b51d376…`) distinto del de su SDK (`0x0516ebb4…`). Aquí no se usa.

## Riesgos que quedan

- **BN254.** cUSDC en Aztec depende de esa curva, y la decisión del operador está pendiente (`docs/beta/BN254_DECISION_2026-12.md`). Por eso
  el tope es de 100 cUSDC en la wallet por esta vía.
- **Shield puede pausar, cambiar la comisión y rescatar fondos de su portal**, como dueño del contrato. Se comprueba antes de cada depósito, no después.
- **El depósito es público**: dirección de Ethereum, cuenta de Aztec e importe. La persona lo acepta antes de firmar. La vía privada necesita que
  human.tech publique el artefacto de su puente.
