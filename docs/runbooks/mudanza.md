# La mudanza: ledgerchat.org entera en una máquina nuestra

31-12-2026. Con esto, ledgerchat.org funciona **sin Railway y sin Cloudflare**: la app, las cuentas, las comunidades, los mensajes de nuestro motor, los avisos, las llamadas y los archivos, en una máquina que manda el operador.

**Se prueba** en GitHub con una producción inventada, y qué ha salido está en `docs/audit/VERIFICATION_2026-12-31_LA_MUDANZA.md`: se pierde con su gente dentro y vuelve en una máquina vacía, con una orden (`test/selfhost/move.sh`, programa «The move»). **Sin probar:** con los datos de verdad, en una máquina de internet y con teléfonos.

## Qué máquina

Ubuntu 24.04, **procesador Intel o AMD**, 4 núcleos, **8 GB de memoria**, 100 GB de disco e IPv4 pública. Que acepte UDP: Railway no lo hace. Con 16 GB compila más rápido. Los archivos de la gente son lo primero que llena un disco: mientras sigan en R2, 100 GB sobran.

**Recién alquilada, desde tu ordenador** (en Windows, en PowerShell):

```bash
ssh-keygen -t ed25519                    # si no tienes llave. Ponle contraseña
ssh-copy-id root@LA-DIRECCIÓN            # en Windows: type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh root@LA-DIRECCIÓN "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
ssh root@LA-DIRECCIÓN
```

**Y dentro de ella:**

```bash
apt-get update && apt-get install -y git
git clone https://github.com/ledgerchatapp/Ledger-Chat && cd Ledger-Chat
LEDGERCHAT_LANG=es selfhost/machine.sh
```

Pone Docker, memoria de intercambio para compilar, las actualizaciones de seguridad y, si hay una llave, cierra la entrada con contraseña. Se puede repetir. Probado con una máquina de juguete, aún no con una alquilada. **Antes de cerrar esa ventana, abre otra y comprueba que entras.** La contraseña que te dé la compañía no se escribe en ningún chat.

## Un ensayo, la víspera

La de verdad sigue funcionando y nadie nota nada. `--rehearsal` deja fuera lo que podría llegar a la gente: sus archivos, sus avisos, los correos y las firmas del sitio. **Lo que escribas por la red de XMTP sí es de verdad:** pruébalo solo entre dos cuentas tuyas.

1. Haz la carpeta de emergencia **ese día** y ábrela **en la máquina nueva** (`carpeta-de-emergencia.md`).
2. En ella:

   ```bash
   git clone https://github.com/ledgerchatapp/Ledger-Chat && cd Ledger-Chat
   export LEDGERCHAT_LANG=es
   selfhost/ledgerchat bring /ruta/de/la/carpeta/abierta --rehearsal --no-wire --mode lan
   ```

   Lee la base de datos de la app en Railway **sin cambiarla**, si la carpeta tiene su dirección de fuera (`DATABASE_PUBLIC_URL`, que hay que encender en el servicio Postgres). Si no: `--database copia.dump`, hecha con `pg_dump -Fc`. Compilar tarda entre 10 y 40 minutos.
3. **Lee lo que dice.** Las líneas con `LOOK` son cosas que la app tenía y aquí no tendrá. Y el número de cuentas con la fecha de la última: **si no es el de ledgerchat.org, para.**
4. En tu ordenador, y solo en él, haz que `ledgerchat.org`, `www.ledgerchat.org` y `relay.ledgerchat.org` lleven a la máquina (archivo `hosts`). El navegador avisará del certificado: en un ensayo es normal.
5. Entra, lee, escribe, llama. Los archivos de antes no se abren en un ensayo.
6. Al acabar: `selfhost/ledgerchat uninstall --delete-data`, y quita las líneas de `hosts`.

Lo compilado se queda. **Si el día de verdad usas ese mismo código y los mismos ajustes, no se compila otra vez**, y el corte dura lo que tarde la base de datos: minutos. Así que no bajes código nuevo entre medias. Si algo cambió, el programa lo nota y compila.

**Si `bring` se corta a la mitad,** nadie puede abrir lo que quedó: da la misma orden otra vez.

## El día

| Paso | Qué haces | Qué pasa |
|---|---|---|
| Un día antes | En el DNS, baja a 5 minutos el tiempo de los tres nombres. Que ninguno tenga registro AAAA | Nada |
| 1 | En Railway, `MAINTENANCE_MODE=on`. A los cinco minutos, **para el servicio de la app** (la base de datos, no) | La gente ve el aviso y después la web no contesta. Desde aquí nadie escribe allí, y no se pierde nada. El aviso solo no basta: tapa el chat, pero no impide escribir |
| 2 | **Si el motor propio está en uso:** para su servidor en fly.io (`fly scale count 0`) y haz la copia de su base (`infra/wire/README.md`) | Los mensajes que nadie ha recogido vienen en ella |
| 3 | En la máquina: `selfhost/ledgerchat bring <carpeta abierta> --email tu@correo` y `--wire copia-de-su-base.dump`, o `--no-wire` si el motor propio no está en uso | Entera, y aún no entra nadie. Mira el número de cuentas |
| 4 | En el DNS, los tres nombres a la dirección de la máquina, **«solo DNS»** (nube gris en Cloudflare) | En unos minutos la gente llega a la máquina |
| 5 | `selfhost/ledgerchat restart door` | Pide su certificado ahora. Si no, puede esperar varios minutos, porque ya lo intentó antes de que el nombre llevara aquí |
| 6 | `selfhost/ledgerchat doctor`. Entra desde un móvil con datos y haz una llamada | |
| 7 | `selfhost/ledgerchat backup --every-night`, `backup --every-10-minutes` y `watch --every-5-minutes`, y lleva las copias a otra máquina (`state/after-copy`): si esta se rompe, se pierden diez minutos y no un día. Cada copia lleva todos los archivos: `--keep 5` si el disco es justo | |
| 8 | Borra la carpeta abierta | |
| 9 | Cuando todo lleve unos días bien: `selfhost/ledgerchat files-home` | Los archivos vienen de R2 a este disco, comprobados uno a uno. Tarda al menos 16 minutos, por si un móvil estaba enviando. De R2 no se borra nada |

**La nube tiene que ser gris.** Con la naranja, quien llega a la máquina es Cloudflare y no la persona: la tabla de países diría que todo el mundo entra desde Estados Unidos y les cerraría la puerta.

**Volver atrás:** los nombres a donde estaban, el servicio en marcha y `MAINTENANCE_MODE` fuera. Lo escrito en la máquina nueva no está en Railway, así que decide pronto. No apagues Railway en una semana.

## Lo que hacías en la pantalla de variables de Railway

`selfhost/ledgerchat set NOMBRE` pide el valor sin enseñarlo, y lo pone sin cortar a nadie. `unset NOMBRE` lo quita, y `set` solo dice los nombres. Si va dentro de la app, la compila otra vez. Los dos frenos de `continuidad.md`:

```bash
selfhost/ledgerchat set MAINTENANCE_MODE     # on
selfhost/ledgerchat set AZTEC_VALUE_MODE     # exits-only
```

Para cambiar un secreto propio: `selfhost/ledgerchat rotate JWT_SECRET`.

## Lo que cambia

- **De qué país entra cada uno** lo decía Cloudflare. Ahora lo dice una tabla nuestra, hecha con lo que publican cada día los cinco registros de internet, y la app **no arranca sin ella**. Se rehace cada semana. Sabe dónde está registrada la compañía que tiene la dirección, que casi siempre es el país de la persona, y lo que Apple, Cloudflare y Starlink dicen de las suyas. Probada en GitHub con una dirección de cada uno de los siete países cerrados: las siete, bien. Pregunta a tu abogado si basta para lo que la ley te pide.
- **Nadie para un ataque por delante.** Cloudflare absorbía avalanchas de tráfico. Aquí quedan los límites de la app y lo que haga el proveedor de la máquina: pregúntaselo antes de elegirlo.
- **Una sola máquina.** Si se rompe, `restore` pone la última copia en otra. Lo que hubiera entre la copia y el corte se pierde, menos los mensajes, que los teléfonos vuelven a enviar.
- **Las llamadas** van por la máquina, las de dos y las de grupo. En redes que solo dejan salir por el puerto 443 (algunas empresas) no conectarán: Cloudflare sí lo hacía.
- **Los archivos en este disco no caducan.** Los que la gente se manda se quedan hasta que tú decidas. `watch` avisa cuando queda poco sitio.
- **Los avisos con la app cerrada** siguen con sus llaves si estaban en la carpeta. Si el relay guardaba la suya en su disco, cada aparato vuelve a recibirlos cuando se abra la app.

## Lo que sigue siendo de otros

La red de Aztec (pagos), ZKPassport (el documento), los avisos de Apple y Google, el nombre del dominio y la máquina misma. La lista entera: `docs/plan/soberania/DEPENDENCIAS.md`.
