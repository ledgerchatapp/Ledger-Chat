# Los despertares, atacados otra vez (1 de enero de 2027)

Pedido por el operador: mejorar a fondo `docs/research/WAKEUP_PRIVACY.md`. Al revisarlo, el diseño del 24 de diciembre no aguantó. Este informe dice qué se
comprobó y qué no.

## Qué cambia

| | Antes | Ahora |
|---|---|---|
| El diseño | Dos velocidades y sesiones señuelo | Una sola velocidad: abrir la app no cambia nada en la red |
| Personas descubiertas en 90 días | No se había mirado (1,4 % en 14 días) | El de antes, 10,5 % en su modelo (92 % si la gente responde en el acto) y 14,3 % en el corregido. El nuevo, 0,4 %: el azar |
| Batería al día, con el mismo modelo | 2,19 % publicado, 99 % en realidad | 2,94 % |
| Espera media, cada 20 minutos | 11 minutos | 10 minutos, también con la app abierta; 30 a dos despertares por hora |
| Un texto de 1.000 letras | No se decía | 9 despertares, casi tres horas, con los buzones de hoy |
| De quién es la idea | «Ningún otro sistema lo hace» | Groove (OSDI 2022) lo publicó antes y lo midió en un teléfono |

Cambian el documento, el simulador, `lib/blind/wake.ts`, sus pruebas y la sección «Las horas» de `/lab` con sus cuatro traducciones. `lib/blind/client.ts` gana un despertar que escribe, espera y lee. Ningún chat cambia.

## Pruebas

| Qué | Resultado |
|---|---|
| El simulador de diciembre, sin tocar | Da las cifras publicadas, una a una |
| `npm run blind:presence`, 20 repeticiones de 14 días y 10 de 90 | 21 minutos. Las cifras de §2, §5 y §7 salen de ahí. Los mensajeros de hoy pierden (100 %), y con parejas al azar no encuentra nada (entre 0,4 y 1,4 %) |
| `npm run blind:real`: 64 clientes y 4 servidores reales, con captura de red | 14 jornadas comprimidas en 34 minutos. Si abrir la app pide 91 bytes, 78,1 % de personas descubiertas. A una velocidad, nada por encima del azar en 16 ataques (p = 0,26 corregida) |
| La señal dudosa de esa prueba (p = 0,05 en 1 de 16) | Repetida con la regla escrita antes, datos nuevos y parejas sorteadas: p = 0,26. Era suerte |
| El tiempo de trabajo del cliente, con conversación y en silencio | 0,1 millonésimas de segundo de diferencia entre el cierre y la lectura. En la red, el retraso normal es de milisegundos |
| El caso que debe filtrar: la plataforma solo entrega a quien usa la app | 1,4 ± 0,2 % contra un suelo de 0,8 ± 0,1 %: el ataque lo ve |
| `test/unit/blind/wake.test.ts` | El cliente real deja el mismo rastro un día hablando, recibiendo y en silencio. Las tablas del documento son las del código |
| La batería entera de Vitest | 9.889 en verde. 16 archivos en rojo, los mismos sin este cambio: el entorno no pudo descargar el motor de Prisma |
| `check:copy`, `check:patterns`, `check:brand`, `check:merge`, ESLint de lo tocado | En verde |
| TypeScript | Ningún error en lo tocado. Los del resto son de Prisma, por lo mismo |
| `/lab` a 360 px | En inglés, la página real en Chromium. En español, alemán, ruso y chino, la sección sola con sus estilos. Sin desbordes |

## No verificado

- `next build`, y las pruebas que necesitan Prisma: las hace la integración continua.
- Un teléfono. La batería es un modelo, y los 4 segundos entre escribir y leer, una suposición.
- Que en un iPhone la entrega no dependa del uso. Apple dice que sí depende. Es el punto débil (§7 del documento).
- El despertar único del cliente (`BlindClient.wake`) en una red móvil. Y el freno del servidor deja pasar cuatro lecturas por persona y ronda, cuando con la sala llena hacen falta seis.
- Una fuga pequeña en los tiempos: con 32 parejas solo se descarta una grande.
- Android reparte las alarmas según el uso de la app. La primera redacción de §7 no lo decía.
- Una lectura de §3 por alguien de fuera.
- La novedad de lo que §8 llama «no lo hemos encontrado publicado»: no se ha leído todo, y Myco, PingPong y Talek solo en parte.
- Los textos nuevos en alemán, ruso y chino, por alguien que los hable.
