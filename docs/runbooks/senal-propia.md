# Poner nuestro servidor de señal en producción

26-12-2026. Hoy las llamadas se conectan por el servidor público de PeerJS: gratuito, de terceros y sin garantías. Con estos pasos pasan por el nuestro (`relay/src/signalling.mjs`). Son unos veinte minutos y se puede deshacer.

El servidor de señal presenta a las dos personas. No oye nada: la voz va por el servidor de paso (TURN), que no cambia.

## 1. El servicio

En Railway, en el mismo proyecto que la web:

1. **New → GitHub Repo → `ledgerchatapp/Ledger-Chat`**.
2. En **Settings** del servicio nuevo:
   - Root Directory: `relay`
   - Config-as-code: `/relay/railway.toml`
3. En **Variables**:

   | Variable | Valor |
   |---|---|
   | `PORT` | `8080` |
   | `RELAY_ALLOWED_ORIGINS` | `https://ledgerchat.org` y, separados por comas, los demás dominios desde los que se abre la app |
   | `RELAY_ACCESS_TOKENS` | Una contraseña larga al azar (`openssl rand -hex 24`) que no se da a nadie |

   La última cierra lo que la app no usa: sin ella, cualquiera podría guardar ficheros cifrados y registrar avisos en ese servidor. Las llamadas no la necesitan.

4. En **Networking**, dominio propio `relay.ledgerchat.org`, puerto 8080, y el registro CNAME que Railway enseñe.

No hace falta nada más: ni base de datos ni volumen.

## 2. Comprobarlo antes de usarlo

```bash
node scripts/calls/check-signalling.mjs https://relay.ledgerchat.org
```

Cinco líneas con `ok`. Si `/health` contesta con una página web, el servicio está construyendo otra cosa: revisa el paso 1.2.

## 3. Que la web lo use

En el servicio **de la web**, en Variables:

| Variable | Valor |
|---|---|
| `NEXT_PUBLIC_PEERJS_HOST` | `relay.ledgerchat.org` |
| `NEXT_PUBLIC_PEERJS_PATH` | `/peerjs/` |
| `NEXT_PUBLIC_PEERJS_KEY` | `peerjs` |

Se leen al compilar: **hay que volver a desplegar la web**. Después:

```bash
SITE=https://ledgerchat.org node scripts/calls/check-signalling.mjs https://relay.ledgerchat.org
```

La última línea dice si la web se compiló con él.

## 4. Lo que notará la gente

Quien tenga la app abierta desde antes sigue en el servidor público hasta que recargue. Mientras tanto, quien está en uno no puede conectar con quien está en el otro: suena y se queda en «Conectando». Por eso conviene hacerlo a la hora de menos uso, y antes de la apertura, no después.

## 5. Si algo va mal

Quitar las tres variables ya no lleva a nadie a la nube pública: sin ellas, la app usa `relay.ledgerchat.org` igualmente. Para volver a otro servidor, ponlo en ellas y despliega.

**Decisión D-04, cerrada el 31-dic-2026.** Si nuestro servidor cae, la app ya no se pasa a la nube pública de PeerJS. Sigue intentándolo y las llamadas en curso no se cortan. Quien llama mientras tanto lee «Calling is reconnecting. Try again in a moment.», y al otro no le suena. Con la nube pasaba algo peor que esperar: quien veía caído el relay se iba a otro servidor y quien no, se quedaba, así que sonaba y no conectaba nunca. Además, un tercero sabía qué cuenta abría el chat.

## 6. Qué mirar

- `https://relay.ledgerchat.org/health` en el vigilante que ya mira la web.
- Un solo servidor: dos no se ven entre sí. **Si cae, no empieza ninguna llamada nueva:** es lo primero que tiene que vigilar la alarma. Aguantó 18.000 personas en el laboratorio (`docs/audit/VERIFICATION_2026-12-26_LLAMADAS.md`).
- Cada despliegue lo reinicia. Las llamadas en curso no se cortan; las nuevas esperan unos segundos.
