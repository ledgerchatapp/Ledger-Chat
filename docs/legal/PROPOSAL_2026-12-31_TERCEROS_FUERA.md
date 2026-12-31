# Propuesta: tres terceros menos en la Política de privacidad

31 de diciembre de 2026. Para el abogado y el operador (OD-8). **No se ha cambiado ningún texto legal.** Hasta que se apruebe, `lib/docs/pages/legal.ts` nombra a más empresas de las que oyen algo: se equivoca por exceso, no por defecto.

| Fila de hoy | Qué hace el código desde este cambio | Texto propuesto |
|---|---|---|
| «PeerJS, Google and Cloudflare · Setting up and relaying voice and video calls. Call content is encrypted between browsers.» | La llamada se prepara solo en nuestro relay. Google ya no recibe nada. Cloudflare sigue diciendo a cada dispositivo su dirección de red, y lleva las llamadas que no pueden ir directas | «Cloudflare · Setting up and relaying voice and video calls. It sees the IP address of each device that calls, also when the two then connect directly. Call content is encrypted between browsers.» |
| «OpenStreetMap · Drawing the map when a location is shown in a chat. It sees that place and your IP address.» | Ver una ubicación no pide nada a nadie. Solo quien toca la tarjeta abre OpenStreetMap | «OpenStreetMap · Only if you open the map of a location. It then sees that place and your IP address.» |

La portada pedía además los iconos de otras apps a DuckDuckGo, que veía la dirección IP de quien llegaba a esa parte de la página. La política no lo decía. Ya no se piden.

Quien tenga abierta la app de antes puede seguir usando esos servicios hasta que la recargue.
