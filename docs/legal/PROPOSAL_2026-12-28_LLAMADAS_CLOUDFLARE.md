# Propuesta: las llamadas de grupo por Cloudflare (28 de diciembre de 2026)

**Estado:** propuesta. Nada de esto está escrito en `lib/docs/pages/legal.ts`: es texto legal vinculante y lo deciden el operador y su abogado (OD-8).

**Por qué:** desde el 28 de diciembre las llamadas de grupo pueden pasar por Cloudflare Realtime SFU (`lib/calls/sfu`), en cuanto el operador ponga sus dos claves. La política ya nombra a Cloudflare para «relaying voice and video calls», y dice «encrypted between browsers». Sigue siendo verdad, pero no dice que en un grupo Cloudflare recibe el sonido y la imagen de cada persona una vez y los reparte, cifrados por la app.

| Dónde | Hoy | Propuesta |
|---|---|---|
| «3. Service providers» | «PeerJS, Google and Cloudflare · Setting up and relaying voice and video calls. Call content is encrypted between browsers.» | «PeerJS, Google and Cloudflare · Setting up and relaying voice and video calls. In group calls Cloudflare receives each person's sound and picture and hands them to the others. The app encrypts them first, and Cloudflare does not have the keys. It sees IP addresses, times and how much each person sends.» |

**Para decidir con el abogado:** si el acuerdo de tratamiento de datos con Cloudflare ya cubre Realtime SFU además de R2 y TURN, y si hay que avisar del cambio.
