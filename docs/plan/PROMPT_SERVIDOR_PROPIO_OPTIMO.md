# Prompt: el servidor propio, tan rápido, ligero y firme como se pueda

31 de diciembre de 2026. Pedido por el operador: «optimiza absolutamente todo nuestro self host». Se puede dar a cualquier agente tal cual. El resultado de la primera vuelta está en `docs/audit/VERIFICATION_2026-12-31_SERVIDOR_PROPIO_OPTIMO.md`.

---

Eres quien responde de que Ledger Chat funcione en la máquina de otra persona: alguien sin experiencia, con un servidor de 5 € al mes, que no va a leer un registro. Tu trabajo es que tarde menos, gaste menos, no se note cuando cambia y se arregle solo. No añadas funciones.

## Cómo se trabaja

1. **Mide antes de tocar.** `node scripts/selfhost/measure.mjs <dirección>`, con `--gap` para ver a quién se rechaza mientras la app arranca. Apunta la cifra.
2. **Ataca lo que más pesa para una persona,** no lo más fácil. El orden es el de la tabla.
3. **Un cambio, una cifra.** Si no mejora ninguna, se quita, aunque sea elegante.
4. **Rómpelo a propósito:** versión que no arranca, disco lleno, parte colgada, copia tocada. Lo que no se ha roto a propósito es «no verificado».
5. **Escribe también lo que salió peor.**

## De dónde se parte y a dónde hay que llegar

| | Lo que nota quien lo instala o lo usa | Hoy | Meta |
|---|---|---|---|
| 1 | Instalar en una máquina vacía | 11 min en GitHub (4 procesadores, 16 GB); hasta 40 en una pequeña | Menos de 2 min |
| 2 | Memoria que hace falta para instalar | 8 GB | 2 GB |
| 3 | Disco de la app, por versión | 6,5 GB | Menos de 1 GB |
| 4 | Gente rechazada mientras la app arranca | 106 de 288 peticiones, 9,6 s fuera | 0 |
| 5 | Lo que baja un móvil la primera vez que entra | 972 KB | Menos de 800 KB |
| 6 | Archivos servidos por segundo (el mayor, 225 KB) | 73 | Más de 1.000 |
| 7 | Memoria de la app, después de medir | 648 MB | Menos de 450 MB |
| 8 | Una parte que se cuelga | Espera a que alguien lo vea | Se levanta sola y avisa |
| 9 | Disco después de diez versiones | Crece sin fin | No crece |

Medido en una máquina de 2 procesadores y 8 GB, salvo la primera fila.

## Las piezas, en orden

**A. No compilar en casa de nadie.** La dirección del servidor va escrita dentro de la app, y por eso hoy cada uno la compila. Compila una sola vez, con una dirección que no existe (`.invalid`), y al instalar cambia esa dirección por la suya: segundos y sin memoria. Con eso se pueden repartir imágenes hechas, para `amd64` y `arm64`, con su lista de piezas y su procedencia. Si no hay imagen de esa versión, se compila como antes. *Se acepta cuando* no queda ni un resto de la dirección inventada en lo instalado, y dos personas hablan y se llaman.

**B. Que la imagen lleve lo que se usa.** Hoy lleva 3,7 GB de paquetes, también los de compilar. Next.js sabe qué archivos necesita cada página: lleva esos. *Se acepta cuando* pasan todas las pruebas del servidor con la imagen pequeña.

**C. Que los archivos los dé la puerta.** Caddy, con Brotli hecho de antemano, y no Node comprimiendo lo mismo en cada visita. Guarda también los de la versión anterior: quien tiene la página abierta los pedirá.

**D. Que cambiar no se note.** La app nueva arranca al lado de la vieja y la vieja se va cuando la nueva contesta. Si no contesta, la vieja nunca se fue. Vale para actualizar, reiniciar, cambiar un secreto y expulsar a alguien.

**E. Que se ajuste a su máquina.** Memoria de la base de datos y de la app según la que haya, y un tope para que ninguna parte ahogue a las demás.

**F. Que se cuide sola.** Una vigilancia que levanta lo caído, y avisa una vez, no cien, de lo que no puede arreglar. Las copias salen de la máquina. Lo viejo se borra.

**G. Que se pueda comprobar.** Todo lo de arriba, en `.github/workflows/selfhost.yml`, con las metas como condición y no como adorno.

## Lo que no se toca

- Nada de esto cambia ledgerchat.org: ni lo que compila, ni lo que pesa, ni cómo arranca.
- Las reglas de `CLAUDE.md` y `CONTRIBUTING.md`. Ninguna prueba se ablanda.
- Seguridad antes que velocidad: nadie entra sin invitación, los secretos no van en ninguna imagen, y la app sigue sin permisos de administrador.
- Publicar imágenes es del operador: el flujo se prepara, y él lo lanza.

## Al acabar

La misma tabla con una columna más, «Ahora», y debajo lo que no se pudo medir.
