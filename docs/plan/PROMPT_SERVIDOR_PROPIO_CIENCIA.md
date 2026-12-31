# Servidor propio, tercera vuelta: qué dice la investigación y qué se hace con ello

31 de diciembre de 2026. Sigue a `PROMPT_SERVIDOR_PROPIO_OPTIMO.md`. El encargo del operador: contar con fly.io, partir del mismo prompt, buscar descubrimientos científicos que sirvan e integrarlos.

## El prompt

> Eres ingeniero de sistemas de Ledger Chat. Mejora el servidor propio con resultados publicados, no con opiniones. Por cada idea: la fuente, qué promete, un experimento que pueda salir mal y una cifra de antes y después. Entra lo que mejora una cifra sin empeorar otra; lo demás se escribe y se deja fuera. Que quepa en una máquina de fly.io con una sola orden, sin gastar nada sin permiso del operador. Rompe lo que construyas antes de decir que funciona. No debilites ningún control ni toques las llaves de nadie.

## Las ideas

| Resultado publicado | Qué se hace aquí | Decisión |
|---|---|---|
| Diccionarios compartidos entre versiones: RFC 9842 (2025) | Quien vuelve tras una versión nueva baja solo lo que cambió | Dentro |
| BBR: medir el camino en vez de frenar con cada pérdida (Cardwell y otros, ACM Queue 2016; Cao y otros, IMC 2019) | La puerta envía con BBR si el sistema lo tiene | Dentro |
| FastCDC: cortar por el contenido para no guardar lo repetido (Xia y otros, USENIX ATC 2016) | Copias selladas cada 15 minutos que ocupan lo nuevo. Se usa restic, que corta con la misma idea y otro algoritmo (Rabin) | Dentro, en el contenedor único |
| Relevo a relevo: si los dos lados salen por el mismo relevo, nadie de fuera llama a sus otros puertos (RFC 8656) | Las llamadas pasan por un puerto, no por 16.385 | Dentro |
| Fallos metaestables: lo que mantiene la caída es el reintento (Huang y otros, OSDI 2022) | La app ya reintenta con espera al azar (`lib/wire/runner.ts`). En el contenedor único, cada pieza espera por sus propias caídas | Ya estaba; ampliado |
| Padmé: rellenar los tamaños con un 12 % de coste como mucho (Nikitin y otros, PoPETs 2019) | Que el tamaño de un archivo no diga cuál es | Fuera por ahora: hacen falta dos versiones, primero la que sabe leerlo |
| Ajustes de memoria de V8 y caché de compilación | Más páginas por segundo | Fuera: entre 82 y 98 páginas por segundo con todos, sin diferencia fuera del ruido |

## Fuentes

- RFC 9842, Compression Dictionary Transport: https://datatracker.ietf.org/doc/rfc9842/
- BBR, cuándo sí y cuándo no: https://www3.cs.stonybrook.edu/~anshul/imc19_bbr.pdf · borrador vigente: https://datatracker.ietf.org/doc/draft-ietf-ccwg-bbr/
- FastCDC: https://www.usenix.org/conference/atc16/technical-sessions/presentation/xia
- Fallos metaestables: https://www.usenix.org/conference/osdi22/presentation/huang-lexiang
- Padmé: https://petsymposium.org/popets/2019/popets-2019-0056.php
- fly.io, UDP y TCP: https://docs.fly.io/networking/udp-and-tcp · configuración: https://docs.fly.io/reference/configuration · precios: https://fly.io/pricing-update

## fly.io

Una máquina, un disco y una imagen. Varios contenedores con `compose` no sirven: fly.io no da disco a los volúmenes de `compose`, y se perderían los datos. UDP pide una dirección IPv4 propia y el mismo número de puerto dentro y fuera, por eso ayuda que las llamadas usen solo uno. `selfhost/fly/deploy.mjs` lo crea con una orden, dice el precio y espera un SI.
