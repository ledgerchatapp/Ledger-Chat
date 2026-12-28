# PROMPT · Abrir Ledger Chat al público: la app auditada y una portada que lo cuenta todo

> Versión 1 · 28-dic-2026 · escrito sobre `main` en `a94ee75`.
> `CLAUDE.md` y `docs/plan/PROTOCOLO_MAESTRO.md` mandan sobre este documento.
> No repite la auditoría de `PROMPT_AUDITORIA_Y_MEJORA_TOTAL_2026-12-27.md`: la usa, le añade lo construido después y la convierte en una decisión de abrir o no abrir.

Son **tres encargos**, uno por sesión de Claude Code. No los mezcles: quien busca fallos y quien diseña piensan al revés.

| Encargo | Qué deja hecho | Cuándo |
|---|---|---|
| **A · Portada** (Parte B) | Una página que alguien que no sabe nada entiende en un minuto, y que enseña todo lo que se puede hacer | Ya. No depende de Google |
| **B · Auditoría para abrir** (Parte C) | Cada puerta en verde o en rojo, con su prueba | Del 1 al 8 de enero |
| **C · El día de abrir** (Parte D) | La solicitud a Google, el lanzamiento por países y el kit de prensa | Desde el 9 de enero, si la Parte C lo permite |

## Para arrancar

**Encargo A · La portada**

```text
/goal Eres quien dirige el diseño de Ledger Chat y quien escribe su código. Lee enteras las Partes 0, A y B de docs/plan/PROMPT_PRODUCCION_Y_PORTADA_2026-12-28.md, y docs/design/BRAND.md, docs/LANDING.md y docs/design/IPHONE_DUO.md. Haz la portada nueva en los PR de B.10, en ese orden.
Permisos: ramas claude/portada-*, subirlas y abrir PR. No fusiones, no despliegues, no toques lib/docs/pages/legal.ts ni variables de producción.
No se negocia: se conservan el iPhone Duo y todos los iPhone; cada frase tiene su fila en lib/landing/claims.ts; ninguna cifra, cliente, cita ni logotipo inventado; los presupuestos de peso y velocidad no suben; miras cada pantalla con tus ojos en cinco anchos y cinco idiomas antes de darla por hecha.
Cada PR enseña el antes y el después en imagen, y el número antes y después de peso, LCP y desplazamiento.
El objetivo se cumple cuando la tabla de B.11 está entera en verde, con la orden y su salida al lado de cada fila, o con «lo hace el operador» donde lo dice.
```

**Encargo B · La auditoría para abrir**

```text
/goal Eres a la vez quien ataca Ledger Chat y quien decide si se abre al público. Lee las Partes 0, A y C de docs/plan/PROMPT_PRODUCCION_Y_PORTADA_2026-12-28.md y sigue docs/plan/PROMPT_AUDITORIA_Y_MEJORA_TOTAL_2026-12-27.md para el método, el tablero y las filas que ya existen. Empieza por C.1.
Permisos: ramas claude/abrir-*, subirlas y abrir PR. No fusiones, no despliegues, ninguna transacción con valor, nada contra producción que no sea leer una página pública.
No se negocia: nada cuenta sin una orden ejecutada y su salida; toda prueba se ve fallar antes de creerla; un fallo crítico o alto sin arreglar no se escribe en el repositorio, que es público: me lo cuentas a mí en este chat.
No escribas «perfecto», «sin fallos», «imposible de hackear» ni «auditado».
El objetivo se cumple cuando docs/audit/PRODUCCION/PUERTAS.md tiene las 24 puertas de C.6 en verde, en rojo o en «lo hace el operador», cada una con su prueba, y me has dado el veredicto de C.7.
```

**Encargo C · El día de abrir**

```text
/goal Prepara la apertura de Ledger Chat siguiendo la Parte D de docs/plan/PROMPT_PRODUCCION_Y_PORTADA_2026-12-28.md. No envíes ni publiques nada: deja cada texto listo para que lo pegue el operador. Si alguna puerta marcada con ● en docs/audit/PRODUCCION/PUERTAS.md no está en verde, dilo en la primera línea y para.
```

---

# Parte 0 · Lo que este documento no puede prometer

| Se pidió | Lo que nadie puede garantizar | Lo que sí se entrega |
|---|---|---|
| Ningún fallo | No existe ningún programa sin fallos, y ninguna auditoría lo demuestra | Qué se atacó, qué se encontró, qué se cerró, qué queda y cuántos fallos se estima que faltan |
| Ninguna brecha | Ídem | Ningún fallo crítico ni alto **conocido** abierto el día de abrir, y una vía para que quien encuentre otro nos lo diga |
| Que lo entiendan millones | Depende de personas, no del código | Una prueba con personas reales: si 4 de cada 5 no lo explican bien, la página no está terminada |
| Explotar en Twitter | No se controla | Una pieza que se entiende sin sonido en ocho segundos, y todo lo que un periodista o un jurado comprueba después |
| Estar en el 0,1 % | No hay quien lo mida | Los presupuestos y las pruebas de B.11, que cualquiera puede repetir |

Una portada seria se distingue por esto: dice sus límites antes de que se los encuentren. Es la ventaja de Ledger Chat, no una debilidad que esconder.

---

# Parte A · De dónde se parte

## A.1 Las fechas

| Fecha | Qué pasa |
|---|---|
| **31-dic, 18:00 UTC** | No se fusiona nada más (`docs/runbooks/acceso-1-enero-2027.md`) |
| **31-dic, 23:59:59 UTC** | Termina la entrada con wallet de Ethereum |
| **9-ene, aproximadamente** | 12 testers cumplen 14 días seguidos (el panel de Google marcaba 2 el 28-dic). Si alguien se sale, su cuenta empieza de nuevo |
| **Unos 7 días después** | Suele contestar Google |
| **1-feb-2027** | **XMTP Labs apaga la red que hoy lleva todos los mensajes** (`docs/xmtp/SELF_HOSTED_MIGRATION.md`) |
| **23-feb-2027** | Termina la beta de cUSDC |

**Lo más importante de este documento está en esa tabla.** Google podría dar permiso hacia mediados de enero, y dos semanas después dejaría de funcionar el chat para quien acabase de llegar. La puerta P1 («el chat funciona en la red propia») está en **rojo**. Una portada magnífica que lleva a miles de personas a un chat que se apaga el 1 de febrero hace más daño que no tenerla.

## A.2 La portada de hoy, mirada

Capturas del 28-dic, rama `ui-shots`, carpeta `9271f452`.

**Lo que está bien y se queda:** el papel, la tinta y la lima; el titular «Speak freely. Pay privately.»; el iPhone del principio con su interruptor «The two of them / Everyone else»; el iPhone Duo que se abre al deslizar; las manos con teléfono; y que dice sus límites.

**Lo que falla:**

| Qué | Prueba |
|---|---|
| **No cuenta lo que la app hace.** `lib/landing/chapters.ts` no nombra las llamadas de grupo, ni compartir pantalla, ni el enlace directo, ni los regalos, ni programar mensajes, ni los artículos, ni el agente | `grep -ic` de cada palabra: 0 |
| Es larga y repite la misma forma seis veces: texto a un lado, mano al otro | 18.248 px en un iPhone 15 y 16.372 en un ordenador, en el trabajo «landing» del 28-dic |
| A media página hay una pantalla casi vacía, con el texto a medio aparecer. Puede ser el salto de la captura: compruébalo con el dedo | `home-desktop-mid.png` |
| Su mejor idea, el interruptor, sale una vez y no vuelve | `HeroConversation.tsx` es su único uso |
| Pesa más de lo permitido: 65,7 KB de JavaScript (tope 60) y 74,5 KB de CSS (tope 68) | `scripts/ui/mobile-budget.mjs`, trabajo «landing» del 28-dic, en rojo también en #964 y #965 |
| Tarda más de lo permitido en un móvil: 4.150 ms (tope 4.000) | «Lighthouse CI», ejecución 52262639705 |
| A quien decide en una empresa no le habla en ningún sitio | No hay ninguna sección para equipos en `/` |

## A.3 Textos públicos que ya no son verdad

Encontrados el 28-dic leyendo el código. **Se corrigen antes de tocar el diseño** (PR 1 de B.10): una portada bonita que lleva a una ayuda equivocada pierde a la persona en el segundo clic.

| Dónde | Qué dice | Qué pasa de verdad |
|---|---|---|
| `lib/docs/pages/guide.ts:199` | Las comunidades tienen «voice rooms» | **No existen**: el nombre no aparece en `components`, `app` ni `lib` fuera de la documentación |
| `lib/docs/pages/guide.ts:88` y `lib/docs/pages/diagrams.ts:366` | Los archivos llegan hasta 20 MB | Hasta 32 GB por trozos (`lib/chat/large-file.ts`), con el almacén encendido |
| `lib/docs/pages/guide.ts:189` y `lib/docs/pages/diagrams.ts:350` | Las comunidades no van cifradas todavía | Las privadas creadas desde el 24-nov, sí (`communityMls` en `lib/landing/claims.ts`) |
| `lib/docs/pages/ledger-chat.ts:40`, `:130`, `:145`, `:149` | Un mensaje puede ir por nuestro servidor sin cifrar | Esa vía se cerró. Comprueba T-31 en el prompt del 27-dic: los mensajes antiguos pueden seguir guardados |
| `components/chat/MessageBubble.tsx:539` | «Group calls are not available yet» | Las hay desde diciembre |
| `lib/docs/pages/ledger-chat.ts:431` | «We do not distribute it anywhere else» | Está en prueba cerrada en Google Play |
| `components/landing/site/Chrome.tsx:151` | En las capturas de CI, los pagos van «only on the Aztec test network with tokens that have no value» | Depende de un interruptor. **Mira la página desplegada**: si allí lo dice, es el fallo más grave de la lista, porque la beta mueve dinero real |

El texto legal (`lib/docs/pages/legal.ts`) no se toca: se propone en `docs/legal/` (OD-8).

---

# Parte B · La portada

## B.1 La idea, en una frase

> **Cada conversación tiene dos lados: lo que ven las personas que hablan y lo que ven todos los demás. La portada enseña siempre los dos.**

Es lo único que casi ninguna app de mensajería enseña, es verdad, y ya está en la página, en el interruptor del principio. Se convierte en el hilo de todo:

- Un solo interruptor, **«The two of them / Everyone else»**, que acompaña a la persona y cambia **todas** las escenas a la vez. Cada mensaje, llamada, pago y archivo tiene su otro lado.
- El otro lado usa el «cifrado» de la marca (`docs/design/BRAND.md` §5): la misma conversación tal como la ve la red. Es CSS y texto, no vídeo. Pesa casi nada.
- Donde el otro lado **sí** ve algo, se enseña también: quién paga la comisión, cuándo se habla, qué guarda nuestro servidor. Ahí es donde un director de seguridad decide que esto va en serio.

No hace falta una segunda idea. Si una escena no se explica mejor con los dos lados, sobra.

## B.2 Para quién y qué tiene que quedar

| Quién llega | Lo que pregunta | Dónde se contesta |
|---|---|---|
| Alguien que ha visto un vídeo en X | ¿Qué es y por qué me importa? | La primera pantalla, sin deslizar |
| Quien decide en una empresa, un despacho, una redacción o una clínica | ¿Quién puede leer esto? ¿Quién responde? ¿Está auditado? | Capítulos 8, 9 y 10 |
| Un jurado o un ingeniero | ¿Es verdad? ¿Dónde lo compruebo? | Cada afirmación lleva a su prueba |
| Quien ya lo usa | ¿Qué más puedo hacer? | El mapa (capítulo 11) |

**La primera pantalla se entiende sin saber qué es cifrado, blockchain, Aztec ni MLS.** Esas palabras aparecen después, cuando ya hay motivo para leerlas.

## B.3 El método para que se entienda

Es lo que decide si la página está terminada. No lo decide el gusto de nadie.

1. **Cinco segundos.** Se enseña la primera pantalla cinco segundos a una persona que no conoce el proyecto y se le pregunta qué es y para quién.
2. **Un minuto.** Desliza a su ritmo. Después, sin la página delante: ¿qué puedes hacer con ella? (tres cosas) · ¿quién puede leer tus mensajes? · ¿qué necesitas para empezar? · ¿funciona sin internet? · ¿han revisado la seguridad personas de fuera?
3. **Se aprueba** cuando 4 de cada 5 personas contestan bien cada pregunta. La última es la que más importa: si alguien sale creyendo que hay una auditoría externa, la página engaña aunque cada frase sea cierta.
4. **Si falla**, se cambia una sola cosa y se repite con personas nuevas.

**Quién:** los 12 testers de la prueba cerrada y sus familias valen, y además Google pregunta qué dijeron los testers y qué se cambió por ellos. **No inventes las respuestas ni las simules.** Deja preparada la hoja (`docs/play/HOJA_PORTADA.md`), corta y en su idioma, y pon la fila en «lo hace el operador».

## B.4 El inventario: todo lo que se puede hacer

Es la fuente de la que salen el mapa, los capítulos y las etiquetas. Vive en un fichero nuevo, `lib/landing/capabilities.ts`: identificador, grupo, frase, ruta, afirmación de `claims.ts`, prueba en el repositorio y dónde funciona (web, Android, ordenador). **Antes de escribir cada fila, abre la función y úsala.** Los estados de abajo son los que dice el código el 28-dic; el de producción lo mandan los interruptores.

| Grupo | Qué puedes hacer | Estado | Hoy en la portada |
|---|---|---|---|
| **Hablar** | Chats y grupos cifrados; notas de voz, fotos, vídeo, encuestas, reacciones, stickers y GIF | En marcha | Sí |
| | Responder, editar, borrar para todos, fijar, guardar, buscar en tu dispositivo | En marcha | No |
| | Mensajes que se borran solos y chat secreto (15 segundos) | En marcha | A medias |
| | Artículos con títulos, tablas y fórmulas, dentro de un chat | En marcha | No |
| | Programar un mensaje (lo envía tu dispositivo) | En marcha | No |
| | Notas privadas entre tus dispositivos | En marcha | No |
| | Archivos de hasta 32 GB, cifrados antes de subir | Depende del almacén | Sí |
| | Comprobar con quién hablas: número de seguridad | En marcha | No |
| **Llamar** | Voz y vídeo; la llamada sobrevive al cambio de red | En marcha | Sí |
| | **Llamadas de grupo** cifradas por la app | En marcha | **No** |
| | Compartir pantalla: ordenador, y iPhone o iPad con iOS 27 | En marcha en ordenador. Sin probar en un iPhone real. Chrome en Android no puede | **No** |
| | Agendar una llamada con su cita en el calendario; ocultar tu dirección IP | En marcha | No |
| **Sin internet** | **Enlace directo** (`/direct`): mensajes y vídeo entre dos aparatos en la misma wifi o punto de acceso | En la web. **Sin probar en teléfonos reales** | **No** |
| | Mensajes por Bluetooth (`/nearby`) | Solo en la app de Android 1.1.0. Sin probar en teléfonos reales | **No** |
| **Pagar** (solo en la web) | Pago privado en cUSDC dentro del chat | Beta cerrada, hasta el 23-feb | Sí |
| | Pedir un pago; cartera y panel en tu dispositivo | Beta cerrada | A medias |
| | Acuerdos con fianza y pagos en el tiempo | Sin activar | En «próximamente» |
| **Tu identidad** | Cuenta con llave de acceso, sin número ni correo; @usuario y QR | En marcha | Sí |
| | Sello verificado con ZKPassport, sin entregar el documento | En marcha | Sí |
| | Varios dispositivos; copia de seguridad cifrada | En marcha | No |
| **Con más gente** | Comunidades privadas (cifradas) y públicas (nuestro servidor guarda lo publicado) | En marcha | A medias |
| | Estados de 24 horas | En marcha. **Los guarda nuestro servidor, sin cifrado de extremo a extremo** | No |
| | Regalos numerados, sin valor y fuera de cadena; el juego Overlap (`/play`) | En marcha | No |
| **Para equipos** | Tu agente de IA te pide permiso en el chat (`packages/ledgerchat-agent`) | Primera prueba en vivo en curso | No |
| | Ledger Relay: el servidor de llamadas, para que lo lleves tú | En marcha para llamadas | En `/how-it-works` |
| | Código abierto, `/record`, `/protocol`, `/trust`, `/status`: comprobarlo todo | En marcha | A medias |

**Dos reglas que evitan un disgusto**

- **`/direct` y `/nearby` entran en la portada cuando la prueba con dos teléfonos esté pasada**, no antes. Las hojas están en `docs/audit/VERIFICATION_2026-12-28_ENLACE_DIRECTO.md` y `docs/audit/VERIFICATION_2026-12-28_CERCA.md`. Mientras tanto, el capítulo se construye y queda apagado.
- **El enlace directo no es «chat sin internet» a secas.** Hace falta la misma wifi o el punto de acceso de uno de los dos, haber abierto la página antes con internet y tener los dos la pantalla abierta. Se dice en la misma pantalla, no en una nota.

## B.5 El guion

Once capítulos. **La página no puede medir más que hoy**: lo nuevo cabe porque las seis filas iguales se convierten en tres escenas distintas. Los textos son propuestas en inglés, que es el idioma de origen de `lib/landing/chapters.ts`; las traducciones van en los cinco idiomas.

**1 · Primera pantalla.** iPhone 18 Pro, como hoy.
> **Speak freely. Pay privately.**
> Messages, calls, files and money in one app. Encrypted on your device. No phone number.

- Un botón, «Open Ledger Chat», y al lado la insignia de Google Play con su estado real (`lib/brand/stores.ts`).
- El interruptor de los dos lados, con una frase que invite a tocarlo. En el móvil tiene que verse sin deslizar: hoy, a 390 × 844, asoma el borde del teléfono y el interruptor queda debajo.
- Fuera de esta pantalla: la lista de redes y logotipos. Baja al capítulo 10.

**2 · One conversation.** El teléfono se queda quieto y **es la conversación la que avanza** con el dedo: un mensaje, una nota de voz, una llamada, un pago. Una sola escena donde hoy hay tres filas. Al pasar al otro lado, cada pieza se vuelve lo que ve la red.

**3 · Open it, and the conversation opens with it.** El iPhone Duo, intacto: sus 181 fotogramas y su ángulo. Un ajuste: fijado dos pantallas de deslizamiento en vez de tres. La película, con un toque.

**4 · Everyone in the call.** Tres iPhone, tres personas; una comparte la pantalla de su portátil (`public/landing/desktop`). Al deslizar se va una barra de cobertura y la voz sigue.
> Up to a whole group, on one call. Your app encrypts your voice and your face before they leave.

No escribas un máximo de personas: con más de ocho cámaras no está verificado.

**5 · No internet? You are still two people.** *(apagado hasta la prueba con teléfonos)* La escena que nadie espera. Dos iPhone frente a frente se enseñan sus códigos. Las barras de cobertura y la wifi **se vacían con el deslizamiento**, y el mensaje cruza igual, por una línea de lima. En el otro lado no hay nada que ver, porque nada salió de la habitación.
> Two phones, the same Wi-Fi, no internet and no server.

**6 · Pay without being watched.** La mano con el teléfono, que se queda. Beta cerrada, solo en la web, comisión pública: en la misma pantalla. Los dos lados son aquí la explicación entera.

**7 · Just you.** Sin número. La historia de ZKPassport (`IdentityShowcase`) reducida a la mitad: hoy es la sección más densa de la página.

**8 · For work that cannot leak.** Nuevo, para quien decide. Cuatro situaciones, sin nombrar clientes: un consejo que prepara una operación, un despacho con un cliente, una redacción con su fuente, un equipo médico. En cada una: qué se manda, quién lo lee, quién no. Debajo, la puerta: `/brief`, `/security`, el relay propio y cómo escribirnos.

- **No digas** que cumple el RGPD, HIPAA, ISO ni ninguna norma: nadie lo ha certificado.
- **No digas** que sirve para datos de pacientes o secretos profesionales sin el límite al lado: sin auditoría externa, esa decisión es suya.

**9 · What everyone else sees.** El momento de la página. El papel se vuelve tinta con el deslizamiento y la página entera pasa **al otro lado**. Una tabla corta: qué ve la red, qué ve nuestro servidor, qué ve Cloudflare en una llamada de grupo, qué queda en tu navegador sin cifrar. Sale de `lib/privacy/server-sees.ts`, no se escribe aparte.
> We publish what we can see. Ask your messenger to do the same.

**10 · Don’t take our word for it.** Código, pruebas, registro público y límites. La frase «an internal security review, not an external audit» va aquí, en tamaño de lectura. Con ella, las redes sobre las que funciona.

**11 · Everything you can do.** El mapa entero de B.4: seis grupos, una línea por función, su estado y **un enlace que la abre**. En el móvil, grupos plegados con `<details>`, sin JavaScript. Es lo que hace que nadie se vaya sin saber que `/direct` existe. Se repite, completo y enlazable, en `/everything`, para el buscador y para enviarlo.

**Cierre.** «Take privacy with you.», la insignia de la tienda, cómo instalarla en un iPhone, cinco preguntas y el pie.

## B.6 El movimiento

| Regla | Por qué |
|---|---|
| El desplazamiento es del navegador. Nada lo secuestra, lo frena ni lo encaja | Regla de `docs/LANDING.md`, y lo primero que se nota mal hecho |
| Solo tres escenas fijadas: 2, 3 y 5. Ninguna más de dos pantallas | Más, y la página parece rota |
| Una escena avanza **con** el dedo y retrocede con él. Nada se mueve solo | Regla 5 de la marca |
| Solo `transform` y `opacity`. Se lee primero y se escribe después | Es lo que da 60 fotogramas en un Pixel 7 |
| Prueba primero las animaciones de CSS ligadas al desplazamiento, con `ScrollMotion.tsx` de reserva. **Mira hoy** qué navegadores las tienen | Quita JavaScript, y sobran 5,7 KB |
| Con «reducir movimiento», cada escena enseña su final, completa | Ya es así; que siga |
| Ninguna pantalla en blanco: el texto nunca espera a una animación para poder leerse | Se ve en la captura de media página |
| Sin JavaScript, la página se lee entera | Ya es así; que siga |

## B.7 Los detalles que separan una página buena de una obra seria

- **Los iPhone:** la misma luz, la misma hora (9:41), la misma batería. Las pantallas de dentro son la app de hoy, no una versión ideal: se regeneran con `scripts/landing`, y `components/device/IosStatus.tsx` dibuja la barra.
- **Una sola historia:** Amara y Jonas, el mismo encargo y el mismo importe de principio a fin. Quien lea despacio encuentra que todo encaja.
- **Titulares:** Martel, dos líneas como mucho, sin una palabra sola en la última. Compruébalo en alemán y en ruso, que son los que se rompen. Hoy el primero ocupa tres líneas en español en un móvil.
- **La lima, una vez por pantalla** (regla 2 de la marca), y es la que lleva la mirada a lo que importa.
- **Bordes:** a 360, 390, 768, 1024, 1440 y 1920 px, nada cortado ni a menos de 16 px del filo. En el iPhone Duo abierto (951 px), dos columnas que respetan el pliegue.
- **El dedo:** 44 px de blanco como mínimo; el interruptor contesta en menos de 100 ms.
- **Teclado y lector de pantalla:** el interruptor se anuncia y cada escena tiene su texto equivalente. Un solo `h1`, y los títulos en orden.
- **Estados:** solo las cuatro etiquetas de `claims.ts`. Nada de «pronto» sin fecha ni de «nuevo».
- **Enlaces:** ninguno lleva a una página vacía, a un 404 ni a una función que pide entrar sin avisar.
- **Dentro de la app de Android,** la portada no se enseña (`components/edition/AppHome.tsx`), y desde la app no se llega a ninguna página que hable de la wallet: la versión 1.0 declara a Google que no tiene dinero.

## B.8 Lo que se ve fuera de la página

- **La tarjeta al compartir** (`app/opengraph-image.tsx`): los dos lados, legible a 300 px de ancho.
- **Una película de 20 a 30 segundos,** vertical y horizontal, que se entiende sin sonido en los primeros ocho: la conversación, el otro lado, la frase. Hecha con pantallas reales. El proceso está en `scripts/landing/duo-film`.
- **`/brief`:** una hoja para imprimir, con las mismas frases y la misma fecha que la portada.
- **Para una sala:** `docs/conferences` ya tiene guiones y diapositivas. Ponlos al día con lo de diciembre y ensaya la demostración de 90 segundos, con su plan por si falla la wifi. `/direct` es ese plan, y además es la demostración.
- **Buscadores:** título, descripción, `sitemap.ts` con `/everything`, y los datos estructurados de la aplicación sin valoraciones inventadas.

## B.9 Lo que no puede aparecer

Cifras de usuarios, de descargas o de dinero que no salgan de una fuente en directo · «el más seguro», «militar», «imposible de hackear», «100 %» · logotipos de empresas como si nos usaran · citas de personas que no existen · «auditado» · «anónimo»: la red sabe quién paga la comisión y cuándo se habla · cuentas atrás · ventanas que se abren solas · rastreadores de terceros · que Aztec, XMTP, Cloudflare, ZKPassport o Google nos respaldan.

## B.10 Los PR, en orden

| PR | Qué lleva | Se puede fusionar solo |
|---|---|---|
| 1 | Los textos falsos de A.3, en cinco idiomas, y sus tests. `honest-landing.test.ts` exige hoy que la documentación **no** diga cómo empezar una llamada de grupo: ese test también está anticuado | Sí |
| 2 | `lib/landing/capabilities.ts` y su test: cada función con su prueba, su ruta viva y su etiqueta | Sí |
| 3 | `/everything`, solo HTML | Sí |
| 4 | Quitar peso: JavaScript por debajo de 60 KB, CSS por debajo de 68 y LCP por debajo de 4 s, **sin cambiar nada de lo que se ve** | Sí |
| 5 | El interruptor de los dos lados, para toda la página | Sí |
| 6 | Capítulos 1, 2 y 3 | Sí |
| 7 | Capítulos 4 y 6, y el 5 apagado | Sí |
| 8 | Capítulos 7 a 11 y el cierre | Sí |
| 9 | Tarjeta, película, `/brief` y las diapositivas | Sí |

Cada PR deja la portada entera y publicable. Nunca hay una versión a medias en `main`.

## B.11 Cuándo está terminada

| Qué | Cómo se comprueba | Tope |
|---|---|---|
| Se entiende | La hoja de B.3, con personas | 4 de cada 5. **Lo hace el operador** |
| Cada afirmación tiene prueba | `claims-register.test.ts` y el test nuevo de `capabilities.ts` | Todas |
| Todo lo que la app hace está | El test compara `capabilities.ts` con las rutas y los ajustes de la app | Ninguna fuera sin motivo escrito |
| Peso | `scripts/ui/mobile-budget.mjs` | 60 KB, 68 KB y 60 KB de imagen |
| Rapidez en móvil | Lighthouse móvil, la mediana de tres | LCP de 4 s o menos; objetivo, 2,5 s |
| Desplazamiento | `scripts/ui/landing-webkit.mjs` | Los de `docs/LANDING.md` |
| Largo | El mismo | 18.000 px o menos en un iPhone 15 |
| Accesibilidad | axe, teclado y un lector de pantalla de verdad | 0 fallos AA |
| Cinco idiomas, seis anchos | Capturas, miradas una a una | Nada cortado ni en inglés donde no toca |
| Los iPhone siguen | `devices.test.ts` | Duo, 18 Pro y las manos |
| Marca y textos | `npm run check:brand`, `npm run check:copy`, `npm run check:patterns` | En verde |

Los presupuestos **no se suben** para que quepa el diseño nuevo.

---

# Parte C · La auditoría para abrir

El método, los niveles de gravedad, el tablero y las filas ya están en `PROMPT_AUDITORIA_Y_MEJORA_TOTAL_2026-12-27.md` y en `docs/audit/AUDITORIA_TOTAL/REGISTRO.md`, donde siguen sin empezar las fases F4 y F9 a F15 y la segunda pasada. Aquí va lo que falta para decidir.

## C.1 Primero, la puerta que lo decide todo

**P1: el chat tiene que funcionar en nuestra red antes del 1 de febrero.** El motor está escrito y apagado (`docs/wire/STATUS.md`), y falta desplegar su servidor, que es del operador. Antes de auditar nada más, contesta en una página:

1. ¿Qué falta, tarea a tarea, para encenderlo? ¿Cuántos días y de quién depende cada una?
2. ¿Qué le pasa a quien entre en enero y no abra la app hasta febrero?
3. ¿Qué se ve en la app si el 1 de febrero no está? ¿Lo dice, o los mensajes desaparecen en silencio?
4. Tu recomendación: abrir antes del cambio, después, o abrir solo en uno o dos países pequeños.

Su auditoría propia está en `PROMPT_AUDITORIA_MOTOR_PROPIO_2026-12-27.md`.

## C.2 Lo construido después de la última auditoría

Solo lo ha revisado quien lo escribió. Cada fila se prueba **contra el código en marcha**, no leyéndolo.

| ID | Pieza | Qué se intenta |
|---|---|---|
| GC-01 | Llamadas de grupo (`lib/calls/sfu`) | Oír sin estar en la lista. Que quien se fue siga oyendo, y cuánto. Entrar con la sesión de vídeo de otra cuenta |
| GC-02 | Ídem | Cuánto gasto puede provocar **una sola cuenta** en una hora. No hay tope, por decisión del operador: mídelo y díselo en privado, con la alerta de facturación que propones |
| GC-03 | Ídem | Hacerse pasar por otra persona de la misma llamada, con ayuda del servidor. Hoy las tramas no van firmadas (`THREAT_MODEL.md`) |
| GC-04 | Ídem | Que el micrófono siga abierto sin nada en pantalla: otra pestaña, otra página, pantalla bloqueada, una llamada normal que entra |
| DL-01 | Enlace directo (`lib/direct`) | Un código pegado en una pared que apunte a otro sitio. Un código a medias, gigante o repetido |
| DL-02 | Ídem | Que la página guardada para usar sin red sea vieja o esté alterada. Cuánto vive una versión con un fallo conocido |
| DL-03 | Ídem | Texto o nombre que se convierta en código o en un enlace dentro de la página |
| NB-01 | Cerca, por Bluetooth (`android/`, `lib/nearby`) | Seguir a una persona por su teléfono. Hacerle gastar la batería. Llenar la malla |
| NB-02 | Ídem | Que otra página, u otra app, hable con la nuestra como si fuera `ledgerchat.org` |
| NW-01 | Dispositivo nuevo | Que alguien acepte un aparato que no es suyo por cansancio: cuántas veces seguidas se puede preguntar |
| PL-01 | Edición de Android | Llegar desde dentro de la app a cualquier página que ofrezca o enlace la wallet |
| CO-01 | Coherencia | Las filas de A.3. Una pantalla que promete una protección que no existe **es un fallo de seguridad**, y se clasifica como tal |

## C.3 Todo el recorrido, como lo haría una persona

Seis personas inventadas, cada una con una cuenta de prueba, de principio a fin y con fallos por medio (sin red, móvil bloqueado, app cerrada de golpe, batería al 5 %): quien llega de X y nunca ha oído hablar de esto · quien pierde el teléfono · quien recibe acoso · quien paga por primera vez · quien solo usa un lector de pantalla · quien administra una comunidad de mil personas.

Por cada una: dónde dudó, dónde se perdió, qué leyó que no era verdad. Los bloqueos cuentan como fallos altos aunque el código esté bien.

## C.4 En la mano

Ningún emulador cierra estas filas. Las hace el operador con el Redmi, el Samsung y un iPhone con iOS 27, y tú le das **una sola hoja de 45 minutos** que junte `docs/play/HOJA_PARA_EL_TELEFONO.md`, las de enlace directo y Bluetooth, y una llamada de grupo de tres con cambio de wifi a datos. Cada paso, con lo que tiene que ver y una casilla.

La llamada de tres ya le funcionó al operador el 28-dic. Falta apuntar con qué aparatos, y si el registro del servidor decía «through Cloudflare».

## C.5 La revisión de fuera

Hasta que exista, `"audit": null`. Prepara lo que hace falta para encargarla: alcance por prioridad (las claves de la private wallet, el motor propio, las claves de las llamadas de grupo), preguntas concretas, tamaño del código y cómo se reproduce. Actualiza `docs/audit/EXTERNAL_REVIEW_PACKAGE.md`, que es de antes de todo esto. Mientras llega: una recompensa por fallos con alcance y límites claros, si el operador la aprueba, y `SECURITY.md` probado mandando un aviso de verdad.

## C.6 Las puertas

Las 16 de `docs/audit/PRODUCCION/PUERTAS.md`, puestas al día, y estas ocho. ● significa que un rojo o un «sin verificar» basta para no abrir.

| # | Puerta |
|---|---|
| P17 ● | Ningún fallo crítico ni alto conocido abierto, tras la segunda pasada |
| P18 ● | Las filas de C.2 atacadas, con su prueba |
| P19 ● | Ninguna página pública promete algo que no existe (A.3 a cero) |
| P20 ● | La hoja de C.4 pasada en tres teléfonos |
| P21 ● | El operador sabe cuánto puede costarle una hora de abuso, y le llega un aviso |
| P22 ● | Desde la app de Android no se llega a la wallet |
| P23 | La portada cumple B.11 |
| P24 | Alguien de fuera ha mirado el alcance de C.5 y ha dado fecha y precio |

## C.7 El veredicto

Una página, para una persona cansada: **se abre, se abre en pequeño o no se abre.** Debajo, lo que se arriesga con cada opción. Después, la lista de lo que no se pudo comprobar. Nunca escondas un rojo dentro de un párrafo.

---

# Parte D · El día de abrir

1. **Vuelve a leer las normas de Google** ese mismo día: [requisitos de la prueba cerrada](https://support.google.com/googleplay/android-developer/answer/14151465). Lo que hay en `docs/play/README.md` es del 24-dic.
2. **Las respuestas para pedir producción,** con hechos: cómo se encontró a los testers, qué usaron, qué dijeron, **qué se cambió por ellos**, para quién es y cuántas instalaciones se esperan. Lleva desde hoy un diario de una línea por cada comentario de un tester y el PR que lo arregló. Sin él, esa respuesta sale vacía.
3. **La versión sin dinero sigue siendo sin dinero.** Google pide cuenta de organización para publicar una cartera.
4. **Primero, uno o dos países pequeños durante una semana.** La primera publicación no admite porcentajes. Se para con las condiciones de `PUERTAS.md`.
5. **La portada cambia el mismo día:** la insignia de Google Play pasa a su estado real, y nada más.
6. **Para contarlo:** la película, un hilo de siete mensajes, un texto para quien organiza conferencias y otro para prensa. Cada frase con su enlace a la prueba. En el hilo, uno de los siete dice los límites.

---

# Parte E · Lo que decide el operador

| # | Decisión | Recomendación |
|---|---|---|
| **O-1** | ¿Se abre antes de pasar a la red propia? | **No a lo grande.** Uno o dos países pequeños mientras P1 esté en rojo, y la campaña cuando esté en verde |
| **O-2** | ¿Se encarga una revisión externa, y con qué presupuesto? | Sí, aunque llegue después de abrir. Es lo primero que pregunta una empresa, y hoy la respuesta es «ninguna» |
| **O-3** | ¿Dónde escribe una empresa interesada? | Un correo o una cuenta de Ledger Chat atendida. Sin eso, el capítulo 8 no se publica |
| **O-4** | ¿`/direct` en la portada? | Sí, en cuanto pase la prueba con dos teléfonos: 15 minutos |
| **O-5** | ¿Hay recompensa por fallos? | Sí, pequeña y con alcance claro |
| **O-6** | Tope o alerta de gasto en Cloudflare | Alerta, por lo menos. Hoy no hay ninguna de las dos en el código |
