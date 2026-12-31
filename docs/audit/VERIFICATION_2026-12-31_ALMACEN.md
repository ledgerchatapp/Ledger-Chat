# Verificación, 31 de diciembre de 2026: los archivos, en cualquier almacén

Filas B3-01 y B3-02 del prompt 2 de soberanía. Revisión interna.

**Antes:** los archivos cifrados solo podían estar en Cloudflare R2: la dirección se construía con el número de cuenta de esa empresa. Si cerraba la cuenta, no había otro sitio ni manera de llevarse lo que hubiera.
**Ahora:** con `R2_STORE_ENDPOINT` vale cualquier almacén que hable S3, y los archivos se mudan de uno a otro con la gente usando la app. **Sin esa variable todo es igual que antes**, byte a byte en las firmas.

| Comprobado | Cómo | Resultado |
|---|---|---|
| Lo que firmamos lo acepta un servidor que no es nuestro | `test/storage/real.test.ts` contra `s3s-fs` 0.17.0, que comprueba cada firma: guardar, mirar, leer, listar, borrar, y las direcciones para el navegador | 3 de 3 |
| Una firma cambiada, otro archivo o una clave mala | Lo mismo | Rechazadas |
| 1.301 archivos, más de una página de lista, de un almacén real a otro | Lo mismo, comparados byte a byte. La segunda vez no manda ninguno | Todos |
| La orden que da el operador | `test/storage/order.sh`: sin almacén antiguo se niega; si los dos son el mismo, también; contar no cambia nada; una clave mala la para; con el antiguo vacío no dice que todo está; y no enseña ninguna clave | Bien |
| Almacenes que fallan, cortan la lista, estropean un archivo o lo devuelven cambiado | `test/unit/storage/any-store.test.ts` | 19 de 19 |
| Que esas pruebas saben fallar | Se quitan doce protecciones, de una en una | Las doce las nota alguna prueba |

**Lo que encontró un revisor que no conocía el razonamiento,** antes de subirlo. Todo está arreglado y con su prueba.

- Un almacén que contestaba una página cualquiera con un 200 pasaba por vacío, y la orden decía «Todo está en el nuevo». De ahí la guía llevaba a borrar el antiguo.
- Si el antiguo no contestaba, lo que la gente borra tampoco se borraba del nuevo.
- Un archivo borrado mientras se copiaba podía reaparecer si justo entonces fallaba una pregunta, o si se cortaba la orden.
- La orden comparaba mal los almacenes: tomaba por el mismo a dos cuentas distintas, y por distintos a uno solo escrito de dos maneras.
- Una dirección mal escrita apagaba el almacén sin decirlo. Ahora `/api/health` lo dice.
- La prueba de que no se enseña ninguna clave no podía fallar.

**Lo que decide el diseño**

- La mudanza **no borra nunca** en el almacén de origen.
- Un archivo que llega distinto se quita del nuevo: sin él, la app lee el bueno del antiguo.
- Lo que alguien borra mientras se copia no reaparece.
- Una dirección mal escrita deja la app sin almacén. No se vuelve a Cloudflare por su cuenta.

**No verificado:** R2 de verdad, un proveedor concreto, los archivos de producción, el permiso para la web (CORS) y un móvil. La guía es `docs/runbooks/mudar-almacen.md`.
