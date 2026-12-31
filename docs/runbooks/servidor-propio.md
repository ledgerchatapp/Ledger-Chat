# Ledger Chat en un servidor tuyo

Estado: construido, instalado y probado entero en GitHub, en `amd64` y `arm64`, el 31-12-2026. Sin instalar aún en un servidor alquilado ni usar en un móvil real. La referencia completa, en inglés: [`selfhost/README.md`](../../selfhost/README.md).

## 1. Prepara la máquina

1. Alquila un servidor Linux con 2 GB de memoria o más. Solo si no hay imágenes ya hechas de tu versión, y hay que compilarlas, hacen falta 8 GB.
2. Crea un registro DNS de tipo A, por ejemplo `chat.tudominio.org`, con la dirección del servidor.
3. Abre los puertos TCP 80 y 443, y UDP 443. Para las llamadas, TCP y UDP 3478 y UDP 49152 a 65535.
4. Instala Docker (con Compose 2.24 o posterior), `git` y `gpg`.

## 2. Instala

```sh
git clone https://github.com/ledgerchatapp/Ledger-Chat.git
cd Ledger-Chat/selfhost
LEDGERCHAT_LANG=es ./ledgerchat install
```

Pregunta la dirección, tu nombre y cómo encontrarte. Al acabar imprime un enlace que abre la primera cuenta, la tuya. **El nombre no se puede cambiar después:** las passkeys de tu gente son de ese nombre.

Con las imágenes a mano tarda menos de un minuto. Si hay que compilar y no llega la memoria, se compila en otro ordenador: el programa te dice las dos órdenes.

## 3. El primer día

```sh
./ledgerchat doctor                 # qué va mal y cómo arreglarlo
./ledgerchat backup --every-night   # una copia cerrada cada noche
./ledgerchat backup --check         # que la última copia se puede devolver
./ledgerchat watch --every-5-minutes   # levanta lo que se cae
./ledgerchat invite --people 5      # un enlace para cinco personas, siete días
```

Guarda en otro sitio las copias (`state/backups`) y la llave (`state/backup.key`). Sin la llave no se abre ninguna. Si pones un programa tuyo en `state/after-copy`, recibe cada copia para llevársela.

Para que te avise en el móvil: instala la app ntfy, inventa un nombre que nadie adivine y ejecuta `./ledgerchat install --tell https://ntfy.sh/ese-nombre`. Avisa una vez de cada cosa. No dice nada de nadie, pero quien sepa el nombre puede leerlo.

Haz una llamada con un móvil usando datos y otro con wifi. Es lo único que `doctor` no puede comprobar solo.

## 4. Cuando pasa algo

| Pasa esto | Haz esto |
|---|---|
| No abre | `./ledgerchat doctor` y, si no basta, `./ledgerchat logs` |
| Alguien no debe seguir | `./ledgerchat members remove @nombre`. Sale al momento. Sácalo de los grupos desde la app |
| Sale una versión nueva | `./ledgerchat upgrade --pull`. Arranca al lado de la de ahora y nadie lo nota. Si no funciona, se queda la de ahora |
| Se pierde la máquina | En otra: `LEDGERCHAT_BACKUP_KEY=llave ./ledgerchat restore copia`, y cambia el DNS |
| Has enseñado un secreto | `./ledgerchat rotate JWT_SECRET` (o el que sea). Todos vuelven a entrar |

## 5. Lo que no tiene

Pagos, llamadas de grupo, la app de Google Play y hablar con gente de ledgerchat.org o de otro servidor. Tampoco modo `.onion`.

El nombre y el logo tienen sus normas: `TRADEMARKS.md`.
