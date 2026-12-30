# Cambiar un secreto

Nombres sacados del código el 24-12-2026; la lista completa de variables está en `.env.example`. **Aquí nunca va un valor**, ni un trozo. La fecha del último cambio la apunta el operador en su gestor de contraseñas.

## Qué pasa al cambiar cada uno

### Sin que nadie lo note

`RESEND_API_KEY`, `VAPID_PRIVATE_KEY` (con su pública: la gente vuelve a activar los avisos), `R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_TURN_API_TOKEN`, `TURN_SECRET`, `ALCHEMY_API_KEY`, `COINGECKO_KEY`, `GIPHY_API_KEY`, `ONEINCH_API_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `INTERNAL_CRON_SECRET`, `CRON_SECRET`, `ADMIN_SECRET`, `NEXTAUTH_SECRET` y `ENCRYPTION_KEY` (con `JWT_SECRET` puesto, cambiarlos no cierra ninguna sesión), y las contraseñas dentro de `DATABASE_URL` y `REDIS_URL`.

Crea el nuevo **antes** de anular el viejo. Con la contraseña de Postgres, este orden: nueva contraseña → `DATABASE_URL` y `DATABASE_URL_UNPOOLED` en la app **y** en PgBouncer → desplegar → `/api/health?strict=1` en 200 → anular la vieja.

### La gente tiene que volver a entrar

Solo `JWT_SECRET`. Se cierra la sesión de todo el mundo a la vez; si se ha filtrado, es justo lo que quieres. Al volver a entrar todo sigue ahí, y el pase de verificación se rehace solo. Comprobado en local el 24-12-2026.

### No se cambian sin perder algo

| Secreto | Qué se pierde |
|---|---|
| `PERSONHOOD_ID_SECRET` | La memoria de quién se ha verificado ya: una persona podría abrir una segunda cuenta |
| `PII_ENCRYPTION_KEY` | Lo cifrado con ella, para siempre |
| `ENCLAVE_PIN_PEPPER`, `ENCLAVE_PIN_SECRET` | Todos los PIN |
| `ALPHA_INVITE_PEPPER` | Los códigos de invitación sin usar |
| `AGENT_KEY_PEPPER` | Los agentes vinculados: hay que vincularlos otra vez |
| `XMTP_BACKEND_SUB_PEPPER` | Ver el programa «XMTP propio» antes de tocarlo |
| `GIFTS_RELAYER_KEY` | Es la llave de una cuenta con saldo: muévelo antes |

Guárdalos fuera de Railway (`backup.md`).

## Con el script

`node scripts/ops/secrets.mjs` lee los nombres y valores de Railway y busca cada valor en toda la historia de este repositorio, que es pública. Dice cuáles están a la vista, cuáles faltan y qué hay que hacer con cada una. No cambia nada y no enseña ningún valor.

`node scripts/ops/secrets.mjs --change` hace lo que se puede hacer sin perder nada: claves nuevas para `JWT_SECRET`, `NEXTAUTH_SECRET`, `ENCRYPTION_KEY`, `ADMIN_SECRET` y las de los cron si estaban a la vista (las tres primeras, también si faltan); borra de la web las que estaban a la vista y nadie lee; despliega una sola vez y espera a que la web conteste. Nunca toca las de «No se cambian sin perder algo», ni Postgres, ni las de otras empresas: te dice cuáles son y dónde se cambian.

Necesita un token del proyecto, entorno *production*, en `RAILWAY_TOKEN` (Railway › el proyecto › *Settings* › *Tokens*), y una copia del repositorio con toda la historia (`HISTORY=ruta` si no es esta). Los PR cerrados sin fusionar también son públicos y un clon normal no los trae: `git fetch origin '+refs/pull/*/head:refs/pull/*/head'`. Al terminar, borra el token.

**Postgres**, en Railway: *Database* › *Config* › *Regenerate*. Cambia sola en los servicios que la leen con una referencia (`${{Postgres.DATABASE_URL}}`); donde esté pegada hay que cambiarla a mano, y el script dice dónde. No la cambies editando la variable ni con `ALTER USER`: Railway avisa de que la base y la variable dejan de coincidir.

## Los pasos, a mano

1. Genera el valor en tu ordenador: `openssl rand -base64 48`. No lo pegues en un chat.
2. Cámbialo en Railway y espera a que el despliegue diga *Active*.
3. `/api/health?strict=1` en 200, entra tú, manda un mensaje.
4. Apunta la fecha en tu gestor de contraseñas.

**Con más de una instancia**, durante un despliegue conviven el valor viejo y el nuevo un minuto: alguna sesión puede fallar una vez.

## Si se ha filtrado

Cámbialo ya, aunque sea de los que duelen; la única excepción es pensarlo dos minutos con `PERSONHOOD_ID_SECRET` y `PII_ENCRYPTION_KEY`, porque no hay vuelta atrás. Después, `oncall.md`.
