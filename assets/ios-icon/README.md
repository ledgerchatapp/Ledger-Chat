# Las capas para el icono de iPhone

Cuatro capas planas, a 1024 × 1024 y en su sitio. No llevan brillos, sombras ni transparencia: eso lo pone Icon Composer, y el iPhone lo dibuja en directo.

Hace falta un Mac. En Icon Composer, arrastrar las cuatro, en el orden de sus números (la 1 es la del fondo), y repartirlas en tres grupos:

| Grupo | Capas | Claro (Lente) | Oscuro (Noche) |
|---|---|---|---|
| 1 | `1-burbuja-de-atras` | Tinta `#15171c`, algo de translucidez | Blanco, esmerilado |
| 2 | `2-burbuja-de-delante`, `3-cruce-de-oro` | Blanco con poca opacidad, refracción encendida; oro `#ddab3d` | Negro con poca opacidad; oro `#ffc94f` |
| 3 | `4-contorno` | Tinta `#15171c` | Blanco |

Fondo: el automático del sistema, claro y oscuro. Brillo: automático. Sombra: cromática en el grupo 2, neutra en los demás.
Para «mono» (transparente y tintado): las burbujas y el contorno en blanco, y el cruce en gris medio.

Son valores de partida, sacados de las dos imágenes de `archivos/public/brand/ledger-chat/logo/`. No se han probado en Icon Composer. Mirar el tamaño más pequeño antes de dar por bueno cualquiera.
