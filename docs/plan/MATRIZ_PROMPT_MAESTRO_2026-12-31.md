# El prompt maestro, fase por fase, contra lo que hay

31 de diciembre de 2026, sobre `03ce4fe`. Pedido por el operador: «Integra todo el prompt». Casi todo estaba construido. **Lo que faltaba de verdad para empezar era el servidor propio, y es lo que se ha hecho.** Revisión interna.

| Fase | Estado | Qué hay | Qué falta |
|---|---|---|---|
| 0 · Auditoría y amenazas | Está | `docs/security/`, `docs/audit/`, `docs/protocol/WIRE_SPEC.md` | |
| **1 · Servidor propio** | **Hecho hoy** | `selfhost/`: una orden, tres redes, invitaciones, copias, vuelta atrás. Chat de dos con el motor propio (X25519 + ML-KEM-768) | Un VPS de verdad, un móvil de verdad, modo `.onion`, versión de un solo binario con SQLite, imágenes ya hechas y firmadas, panel web para quien lo lleva (hoy es una orden) |
| 2 · Mensajería completa | Está | Archivos hasta 32 GB, voz, grupos, encuestas, ubicación, programados, temporales, búsqueda local, dispositivos con historial, copias cifradas | Transcribir notas de voz en el aparato. Varios perfiles y perfil oculto |
| 3 · Apps | A medias | Web instalable, y Android (`android/`), sin firmar la última. Avisos con la app cerrada | iPhone y escritorio nativos. Ningún móvil real ha probado lo último |
| 4 · Llamadas | A medias | De dos, con pantalla compartida y por relay | Las de grupo pasan por Cloudflare: en un servidor propio no hay |
| 5 · Metadatos | Poco | La presencia no dice qué chat abres. Buzón ciego en laboratorio (`lib/blind`) | Dos saltos, relleno, retardos y Tor. Hoy el servidor sabe quién habla con quién, y lo dice |
| 6 · Atención al cliente e IA | Poco | Agente propio por MCP (`packages/ledgerchat-agent`) | Widget, bandeja, fuentes, tickets, modelo local |
| 7 · Comunidades, bots y API | A medias | Comunidades, canales, roles, entrada con aprobación, agentes | API pública de bots documentada y con SDK |
| 8 · Pagos | Está, en beta cerrada | Aztec Alpha con topes. Apagados en un servidor propio, y el chat funciona entero sin ellos | Lo que ya siguen `docs/PENDING_OPERATOR.md` y las CUSDC_GATES |
| 9 · Auditoría y lanzamiento | Falta | Prueba de carga escrita, sin ejecutar | Alguien de fuera que lea el cifrado. `docs/ADR/007` y la orden del 27-dic dicen cosas opuestas: decide el operador |

Del prompt también falta el **rumano**: hay inglés, español, alemán, ruso y chino.

## Por qué no se ha seguido con las fases 3, 5 y 6

`docs/audit/N1.md` mide que el eslabón más débil es la red de mensajes: XMTP Labs la cierra el **1 de febrero de 2027**, y pide parar las funciones nuevas hasta entonces. El servidor propio no es una de ellas: funciona con el motor propio y sin XMTP, y sirve para ensayar el paso.

**Orden propuesto**

1. Hasta el 15 de enero: instalar un servidor propio, usarlo una semana con dos móviles (`docs/play/HOJA_DOS_MOVILES.md`), y buscar a quien lea el cifrado.
2. Hasta el 1 de febrero: el paso, con `docs/wire/DIA_DEL_PASO.md`.
3. Después: la fase 5 (dos saltos y relleno), que es donde se gana a los demás; luego llamadas de grupo sin Cloudflare, iPhone, y la atención al cliente.

## Lo que se dijo y no era exacto

El prompt pedía llamadas de grupo con LiveKit y un relay nuevo en Rust. El relay en Rust ya existe (`engine/crates/wire-server`) y se ha usado ese. LiveKit no se ha montado: las llamadas de grupo de la app hablan con Cloudflare, y cambiarlo es un trabajo aparte.
