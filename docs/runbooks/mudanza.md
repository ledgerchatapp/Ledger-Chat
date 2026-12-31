# La mudanza: ledgerchat.org entera en una máquina nuestra

31-12-2026. Con esto, ledgerchat.org funciona **sin Railway y sin Cloudflare**: la app, las cuentas, las comunidades, los mensajes de nuestro motor, los avisos, las llamadas y los archivos, en una máquina que manda el operador.

**Probado** en GitHub con una producción inventada: se pierde con su gente dentro y vuelve en una máquina vacía, con una orden (`test/selfhost/move.sh`, programa «The move»). **Sin probar:** con los datos de verdad, en una máquina de internet y con teléfonos.

## Qué máquina

Ubuntu 24.04, 4 procesadores, **16 GB de memoria** (compilar la app pide 8), 160 GB de disco, IPv4 pública. Abiertos: 80 y 443 (TCP y UDP) y 3478 (TCP y UDP). Con Docker y `git`. Que acepte UDP: Railway no lo hace.

## Un ensayo, sin tocar nada

Se puede hacer cualquier día. La de verdad sigue funcionando y nadie nota nada.

1. Haz la carpeta de emergencia y ábrela **en la máquina nueva** (`carpeta-de-emergencia.md`).
2. En ella:

   ```bash
   git clone https://github.com/ledgerchatapp/Ledger-Chat && cd Ledger-Chat
   export LEDGERCHAT_LANG=es
   selfhost/ledgerchat bring /ruta/de/la/carpeta/abierta --mode lan
   ```

   Lee la base de datos de Railway **sin cambiarla**, si la carpeta tiene su dirección de fuera (`DATABASE_PUBLIC_URL`). Si no: `--database copia.dump`, hecha con `pg_dump -Fc`. Tarda lo que tarde en compilar, entre 10 y 40 minutos.
3. **Lee lo que dice.** Los nombres que deja fuera, y sobre todo los que «llevan dentro de Railway»: esa parte no funcionará aquí.
4. En tu ordenador, y solo en él, haz que `ledgerchat.org`, `www.ledgerchat.org` y `relay.ledgerchat.org` lleven a la máquina (archivo `hosts`). El navegador avisará del certificado: en un ensayo es normal.
5. Entra, lee, escribe, llama. Al acabar: `selfhost/ledgerchat uninstall --delete-data`, borra `selfhost/state` y la carpeta abierta, y quita las líneas de `hosts`.

Lo compilado se queda. **Si el día de verdad usas ese mismo código y los mismos ajustes, no se compila otra vez** y el corte dura lo que tarde la copia de la base de datos: minutos. Así que haz el ensayo la víspera, y no bajes código nuevo entre medias.

## El día

| Paso | Qué haces | Qué pasa |
|---|---|---|
| Un día antes | En el DNS, baja a 5 minutos el tiempo de los tres nombres | Nada |
| 1 | En Railway, `MAINTENANCE_MODE=on`. A los cinco minutos, **para el servicio de la app** (la base de datos, no) | La gente ve el aviso y después la web no contesta. Desde aquí nadie escribe allí, y no se pierde nada. El aviso solo no basta: tapa el chat, pero no impide escribir |
| 2 | En la máquina: `selfhost/ledgerchat bring <carpeta abierta> --email tu@correo` y, si el motor propio está en uso, `--wire copia-de-su-base.dump` | Entera, y aún no entra nadie |
| 3 | En el DNS, los tres nombres a la dirección de la máquina, **«solo DNS»** (nube gris en Cloudflare) | En unos minutos la gente llega a la máquina, que pide su certificado sola |
| 4 | `selfhost/ledgerchat doctor`. Entra desde un móvil con datos y haz una llamada | |
| 5 | `selfhost/ledgerchat backup --every-night` y `watch --every-5-minutes`, y lleva las copias a otra máquina | |
| 6 | Borra la carpeta abierta | |
| 7 | Cuando todo lleve unos días bien: `selfhost/ledgerchat files-home` | Los archivos vienen de R2 a este disco, comprobados uno a uno. De R2 no se borra nada |

**La nube tiene que ser gris.** Con la naranja, quien llega a la máquina es Cloudflare y no la persona: la tabla de países diría que todo el mundo entra desde Estados Unidos y les cerraría la puerta.

**Volver atrás:** los nombres a donde estaban y `MAINTENANCE_MODE` fuera. Lo escrito en la máquina nueva no está en Railway, así que decide pronto. No apagues Railway en una semana.

## Lo que cambia

- **De qué país entra cada uno** lo decía Cloudflare. Ahora lo dice una tabla nuestra, hecha con lo que publican cada día los cinco registros de internet, y la app **no arranca sin ella**. Se rehace cada semana. Sabe dónde está registrada la compañía que tiene la dirección, que casi siempre es el país de la persona. Pregunta a tu abogado si basta para lo que la ley te pide.
- **Nadie para un ataque por delante.** Cloudflare absorbía avalanchas de tráfico. Aquí quedan los límites de la app y lo que haga el proveedor de la máquina: pregúntaselo antes de elegirlo.
- **Una sola máquina.** Si se rompe, `restore` pone la última copia en otra. Lo que hubiera entre la copia y el corte se pierde, menos los mensajes, que los teléfonos vuelven a enviar.
- **Las llamadas** van por la máquina, las de dos y las de grupo. En redes que solo dejan salir por el puerto 443 (algunas empresas) no conectarán: Cloudflare sí lo hacía.
- **Los avisos con la app cerrada** siguen con sus llaves si estaban en la carpeta. Si el relay guardaba la suya en su disco, cada aparato vuelve a recibirlos cuando se abra la app.

## Lo que sigue siendo de otros

La red de Aztec (pagos), ZKPassport (el documento), los avisos de Apple y Google, el nombre del dominio y la máquina misma. La lista entera: `docs/plan/soberania/DEPENDENCIAS.md`.
