# Lo que se dice el día del paso, y un límite que no cabía (2 de enero de 2027)

Pedido por el operador: resolver el self-host y todo lo más importante. Revisión interna. **En ledgerchat.org no cambia nada hasta que se encienda `NEXT_PUBLIC_WIRE`**: todo lo de aquí, menos la comprobación tras desplegar, solo actúa en una versión con nuestro motor.

## Qué faltaba

| Qué | Por qué importa | Ahora |
|---|---|---|
| La documentación nombraba a XMTP en 96 textos vivos | Con el motor encendido habría mentido en cinco idiomas | `lib/i18n/docs/wire.json`, 98 parejas, y `lib/docs/network.ts` las pone con el mismo interruptor |
| «No message goes through our server», en dos sitios | No nombra a XMTP, así que nadie lo había visto. Ese día los mensajes sí pasan por un servidor nuestro, cifrados | Dice que los lleva y no puede leerlos. También dice qué ve: qué cuentas se escriben, cuándo y el tamaño aproximado, y que guarda el texto cifrado 90 días |
| La app decía «Private messages are not on our server» | Lo mismo | Dice que solo los tiene cifrados |
| Un archivo dentro de un mensaje podía tener 700 KB | Nuestro motor admite 500 KB por mensaje (`MAX_BODY`), y en base64 eran 955. Sin almacenamiento de archivos, una foto reducida para caber habría fallado con «Could not attach the file» | 360 KB con nuestro motor, y el aviso dice 360. Con XMTP siguen siendo 700 |
| La portada, el pie y el esquema enlazaban a XMTP | | Solo mientras XMTP lleva los mensajes |
| «After each deploy» se ponía en rojo con la web bien | Railway vuelve a anunciar una versión vieja al retirarla, y la prueba pedía esa. Además cancelaba la de la nueva, que se quedaba sin comprobar | Vale también la última de `main` |

## Pruebas

| Qué | Resultado |
|---|---|
| `test/unit/i18n/docs-network.test.ts`, nuevo | Cada texto que nombra a XMTP tiene pareja, ninguna lo nombra, y ninguna página lo nombra en ningún idioma, salvo las legales y el registro de cambios. Encontró una traducción al ruso que lo nombraba sin que el inglés lo hiciera |
| `remote-attachment.test.ts`, un caso nuevo | El mayor archivo que se admite, con un nombre de 255 letras, cabe en un mensaje del motor |
| `smoke.test.ts`, un caso nuevo | Una web más nueva que lo pedido está bien. Una que no es ni la pedida ni la última, no |

## No verificado

- `next build` con el interruptor encendido, aquí. Lo hace la copia de prueba al desplegar.
- Un teléfono.
- Las traducciones, por una persona nativa.

## Lo que queda para el paso, y no es código

1. Probar la copia con el iPhone y el Android (`docs/wire/COPIA_DE_PRUEBA.md`).
2. La última recogida con una cuenta de verdad.
3. Los textos legales (OD-8).
4. Encender las tres variables. Lo decide el operador.
