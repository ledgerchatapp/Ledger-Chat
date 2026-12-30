# El enjambre: primer piloto

30 de diciembre de 2026, sobre `main` en `862261ce3`. Encargo 1 de `docs/plan/PROMPT_ENJAMBRE.md`. Revisión interna: **aquí hablan agentes, no usuarios.**

## Lo que más daño hacía

**Un mensaje que desaparece no desaparecía del todo.** Una persona simulada mandó una clave en un chat secreto. Se fue del chat a los 15 segundos y se quedó escrita en la lista de chats, en los dos lados, también tras cerrar y abrir la app. Arreglado en #1001.

## La cuenta

`causas 34 = hecha 17 + cubierta 0 + decidida 0 + descartada 4 + bloqueada 1 + aparcada 12 + pendiente 0`

Ninguna es V4: no se ha preguntado a nadie real. La lista entera, con su nivel y su destino, está en `TABLERO_ENJAMBRE/causas.jsonl`.

| PR | Qué | Antes | Después |
|---|---|---|---|
| **#999, caduca el 1 de enero** | La prueba del motor propio y la copia de prueba pedirían el pasaporte | Se para en `/connect` | 14 de 14 |
| #1001 | Lo que deja un mensaje que desaparece | 3 sitios de cada lado | Ninguno |
| #1000 | Pantallas que dicen que podemos leer mensajes que no podemos | 3 | 0 |
| #1002 | A una cuenta nueva se le avisa de un «dispositivo nuevo» | 5 de 16 participantes | No sale |

Los cuatro juntos, en la app compilada y con dos personas: 17 de 17. La batería entera: 8.478 pasan y 84 se saltan. Falló una, por una frase de #1001 que ya está corregida, y su carpeta pasa.

### La segunda tanda, el mismo día

Ocho causas más (C-27 a C-34), en cinco PR que ya están en `main`:

| PR | Qué | Antes | Ahora |
|---|---|---|---|
| #1005 | Un chat que nadie creó, con la cuenta en dos aparatos. Dos preguntas, una encima de otra | Salía, y se quedaba al reabrir | No sale. De una en una |
| #1006 | Mantener el dedo sobre un mensaje, en un iPhone | No hacía nada | Abre su menú |
| #1007 | Un enlace dentro de un mensaje, sin vista previa | Texto muerto | Se abre |
| #1008 | Lo que dicen los relojes del chat | Cuatro cosas mal | Bien, y en cada idioma |
| #1009 | El teclado y el lector de pantalla, con una ventana abierta | Seguían por detrás | Se quedan en ella |

Las pruebas nuevas de #1005, #1006 y #1008, ejecutadas sobre el código de antes (`fca9ff9`): fallan 1 de 9, 6 de 8 y 3 de 4. Sobre `main`, pasan todas. Las de #1007 y #1009 prueban piezas que antes no existían; por eso C-30 y C-34 se quedan en V2.

**Esta tanda se apuntó leyendo los PR, no las conversaciones.** El nivel y el daño los puso quien la apuntó. Cuántas conversaciones hubo y cuánto costaron no está aquí: lo sabe la sesión que las hizo.

## Cuánto creerle

| | Resultado |
|---|---|
| Conversaciones | 8, con 16 participantes y tres modelos |
| Defectos sembrados que vio | **8 de 12.** A dos no llegó. Se le escaparon seis segundos de silencio y una hora cambiada |
| Rumores falsos que dio por vistos | 0 de 2. Son muy pocos para decir nada |
| Coste | 79.500 tokens y 5,8 minutos por participante, de media en 15. Uno se paró antes de acabar |

**No ve el tiempo.** La sala ya lo mide por él: con el mismo defecto dice «ha tardado 6,2 segundos».

## Lo que decide el operador

1. **Decidido el 30 de diciembre: el tiempo de un mensaje que desaparece cuenta desde que se lee** (#1021). Quien abre el chat a los 20 segundos lo ve, y entonces empieza a contar. A cambio, puede esperar días en el otro móvil. La copia de quien lo escribe se va al pasar ese tiempo desde que lo envía.
2. **Decidido el 30 de diciembre: el chat secreto es para los dos** (#1021). Lo activa o lo desactiva cualquiera. En un grupo sigue valiendo solo para lo que escribe cada uno.
3. **¿Tiene producción un relay para las llamadas?** Aquí no lo había, y sin él no se llama con la IP oculta, que viene puesta de fábrica. Se ve en `/status`.
4. **Cuánto gastar en el Encargo 2:**

| Qué se cubre | Conversaciones | Tokens | Horas en un ordenador como este |
|---|---:|---:|---:|
| **La cadena, por parejas.** Lo que se propone | 87 | 14 millones | 3 |
| Las 35 funciones, dos mitades | 631 | 100 millones | 18 |
| La cadena, por tríos | 897 | 143 millones | 26 |

Calculado con lo que costó el piloto, a cuatro conversaciones a la vez en dos núcleos. Los testigos y las tertulias van aparte.

## Lo que ya está bien

Se entiende qué hacer en un chat vacío. Las marcas de enviado, entregado y leído se entienden sin preguntar. «Verify» se encuentra a la primera. El mensaje escrito sin red sale solo y una vez.

## Lo que no se pudo comprobar

- **Nada en un móvil real, ni en Firefox ni en WebKit.**
- **La entrada.** Lleva la comprobación de presencia, y un programa no debe pasarla.
- Un segundo dispositivo, el historial antiguo, las llamadas, los pagos y los grupos.
- Dos de las diez conversaciones previstas no se hicieron.
- **Los participantes tenían una terminal,** además de los mandos de la sala. Uno la usó para mirar la hora. Su navegador sí estaba cerrado a internet.
- Los 100 millones del simulador. Hoy, 800 mundos y 144.162 entregas, sin un fallo.
- La web se conectó a PostgreSQL con otro adaptador de Prisma, porque aquí no se podía descargar su motor.
