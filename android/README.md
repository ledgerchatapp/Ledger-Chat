# Ledger Chat para Android

La app abre `https://ledgerchat.org` a pantalla completa con el motor del navegador del móvil (Trusted Web Activity). Así las passkeys y la base de datos cifrada funcionan igual que en Chrome, y quien ya tiene cuenta la encuentra al abrir la app.

**No edites `app/` ni los archivos de Gradle a mano.** Cambia `twa-manifest.json` y genera el proyecto otra vez:

```bash
npm install --no-save --ignore-scripts --legacy-peer-deps @bubblewrap/core@1.28.1
node scripts/android/generate.mjs
npx vitest run test/unit/android
```

## Qué versión es

La **1.0** no lleva wallet ni pagos: abre la web con `source=twa` y `lib/edition/play.ts` cierra esas pantallas. `LaunchUrls.java` pone siempre esa marca, así que un enlace no puede pedir otra edición. La wallet solo puede entrar con una versión nueva, declarada a Google y revisada.

La **1.0.1** (código 2) abre sin la imagen del logotipo: el color de la página y, en cuanto pinta, la entrada. La imagen de apertura que escribe el generador es un píxel transparente. No se quita del manifiesto: sin ella se vería la pantalla del móvil mientras arranca el navegador.

La **1.1.0** (código 3) añade los mensajes de cerca: por Bluetooth, sin internet (`docs/protocol/NEARBY_SPEC.md`). Su código está en `scripts/android/java/near/` y sus textos en `scripts/android/res/`; el generador los copia. Viene apagado: con él apagado la app se abre exactamente igual que antes, no pide nada y no enciende el Bluetooth. **Necesita `ANDROID_APP_CERT_SHA256`**: sin esa huella Chrome no deja que la página y la app se hablen. Antes de subirla hay que contestar dos formularios nuevos: `docs/play/README.md` §4, «Mensajes de cerca».

La **1.1.1** (código 4) arregla la pantalla que enciende los mensajes de cerca: al girar el teléfono con una pregunta puesta quedaba una ventana invisible que se comía los toques. Además, nada de la app pasa a otro teléfono al cambiar de móvil (Android 12 o posterior), y el icono toma los colores del teléfono en quien los usa (Android 13 o posterior). `NearActivityTest` prueba la pantalla con Robolectric, en el flujo de GitHub.

La **1.1.2** (código 5) recibe fotos, vídeos y archivos desde «Compartir» de otras apps, hasta diez de una vez. Además, un filtro sin categoría dice que la app es de todo `ledgerchat.org`: con él, Chrome debería enseñar los avisos con el nombre y el icono de Ledger Chat en vez de los suyos. Sale del código de `androidx.browser` y **no se ha visto en un teléfono**. **Es la que hay que firmar**: en el flujo de GitHub solo se ha firmado la 1.0 (25 de diciembre de 2026).

La **1.2.1** (código 7) solo cambia el icono: el logo en vidrio (1 de enero de 2027). **No se ha visto en un teléfono.**

## Antes de subirla a Google Play (el operador)

1. Crea la clave de subida en tu ordenador. Te pedirá una contraseña: no la escribas en un chat ni en el repositorio, y guarda dos copias cifradas del archivo.

   ```bash
   keytool -genkeypair -v -keystore upload.keystore -alias upload -keyalg RSA -keysize 4096 -validity 10000
   ```

2. En GitHub, crea el entorno `google-play` con tu aprobación obligatoria y añade tres secretos: `ANDROID_UPLOAD_KEYSTORE_B64` (el archivo en base64), `ANDROID_UPLOAD_STORE_PASSWORD` y `ANDROID_UPLOAD_KEY_PASSWORD`.
3. Lanza el flujo **Android app** desde `main` y descarga `ledger-chat-google-play`.
4. Súbelo a la prueba interna de Play Console con la firma de apps de Google Play activada.
5. Copia la huella SHA-256 de Play Console › Integridad de la app y ponla en Railway, en `ANDROID_APP_CERT_SHA256`. Sin ella la app se abre con la barra del navegador.
6. Comprueba `https://ledgerchat.org/.well-known/assetlinks.json` y abre la app en el móvil.

Cada versión nueva sube `appVersionCode` de uno en uno. Un número usado no se repite.
