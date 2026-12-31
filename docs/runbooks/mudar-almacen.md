# Mudar los archivos a otro almacén

31-12-2026. Los archivos que la gente se manda están hoy en Cloudflare R2, cifrados. Esta guía los lleva a cualquier otro almacén que hable S3, **con la gente usando la app**. Nadie nota nada y se puede volver atrás en cualquier paso.

**Probado** entre dos almacenes reales de prueba, con archivos inventados. **Sin probar:** con R2, con un proveedor concreto, con los archivos de producción ni desde un móvil.

## Antes

1. Crea el almacén nuevo y dentro un sitio **privado** para los archivos. Pide el precio: se paga por lo guardado y, en muchos, por lo que se descarga.
2. En él, permite que la web suba y baje (CORS): origen `https://ledgerchat.org`, métodos `GET`, `PUT` y `HEAD`, cabecera `Content-Type`. Sin esto, el navegador no llega al almacén y los archivos pasan por nuestro servidor, más despacio, o no salen.
3. Pon la misma caducidad que tenga hoy el almacén de R2, solo para `chat-attachments/`. Lo recomendado son 30 días.

## La mudanza

| Paso | Qué haces | Qué pasa |
|---|---|---|
| 1 | En Railway, copia los valores de hoy a `R2_OLD_ACCOUNT_ID`, `R2_OLD_BUCKET_NAME`, `R2_OLD_ACCESS_KEY_ID` y `R2_OLD_SECRET_ACCESS_KEY` | Nada todavía |
| 2 | **En el mismo cambio,** pon los del nuevo: `R2_STORE_ENDPOINT` (`https://…`, sin nada detrás), `R2_STORE_REGION` si lo pide, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY`. Quita `R2_ACCOUNT_ID` y despliega | Lo que se manda va al nuevo. Lo de antes se sigue leyendo del antiguo. Lo que se borra, se borra de los dos |
| 3 | Manda una foto de una cuenta a otra y abre una de antes | Las dos se ven. Si no, vuelve atrás |
| 4 | Donde estén esas variables: `npx tsx scripts/soberania/mudar-almacen.ts` | Cuenta lo que hay en cada uno. No cambia nada |
| 5 | Lo mismo, con `--move` | Copia y comprueba cada archivo, byte a byte. Se puede parar y repetir |
| 6 | Repítela hasta que diga que todos los archivos del antiguo están en el nuevo, y 0 copiados. Compara ese número con el del paso 4 | |
| 7 | Quita las variables `R2_OLD_*` y despliega | Ya no se usa el antiguo |
| 8 | A los 30 días, borra el almacén antiguo. **Lo haces tú, a mano** | La orden no borra nunca nada de donde vienen |

**Volver atrás, hasta el paso 7:** pon los valores de antes en las variables sin `OLD` y los del nuevo en las que lo llevan. Lo que se mandó mientras tanto se sigue leyendo.

## Lo que hay que saber

- Mientras dure, cada descarga hace una pregunta más al almacén nuevo, y dos si el archivo sigue en el antiguo. Si uno no contesta, se le espera 5 segundos.
- Si la orden se corta, deja al lado un fichero `.mudanza-en-vuelo`. **No lo borres:** la próxima vez mira primero lo que se quedó a medias.
- Si el antiguo deja de contestar para siempre, quita las variables `R2_OLD_*`. Mientras estén, lo que la gente borra se borra del nuevo, pero la app lo vuelve a intentar en el otro.
- `/trust` y la documentación seguirán diciendo «Cloudflare R2». Cambia ese texto el día que ya no sea verdad, y la Política con el abogado (OD-8).
- Si `R2_STORE_ENDPOINT` está mal escrito, la app **no** vuelve a Cloudflare: se queda sin almacén y guarda en el disco del servidor. `/api/health` deja de decir `ok` y pone por qué en `services.storage`.
- Los nombres de las variables siguen empezando por `R2_` para no tener que cambiar nada en producción.
- El almacén nuevo ve lo mismo que veía el de hoy: bytes cifrados, su tamaño y la dirección IP de quien los sube o los baja. No puede abrirlos.
