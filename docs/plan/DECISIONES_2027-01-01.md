# Decisiones del operador (1-1-2027): el logo y el modo oscuro

Estado: **decidido por el operador** en el chat del 1-1-2027, después de ver tres versiones del logo en vidrio (Tinta, Lente y Noche). Pidió integrar «el 2 Lente de forma default», y que al activar el modo oscuro en Ajustes «aparezca el 3 Noche», con el modo oscuro «opcional para usuarios que quieran usarlo».

Ninguna mueve dinero, toca claves ni la derivación de cuentas, ni fija texto legal (OD-8).

| | Decisión | Qué regla cambia |
|---|---|---|
| D-1 | El logo por defecto es **Lente**: el mismo trazado, en vidrio ahumado sobre claro | «El logo no se toca» (23-12-2026). El trazado sigue intacto; cambia el material |
| D-2 | Hay **modo oscuro**, opcional, en Ajustes. Por defecto, claro | «Un solo tema claro» en `app/ledger-tokens.css`, `app/globals.css`, `tailwind.config.ts` y `docs/design/BRAND.md` |
| D-3 | En modo oscuro el logo es **Noche**: vidrio blanco sobre tinta, con el oro encendido | |
| D-4 | La wallet privada y el carné también se ven en oscuro | Solo cambia cómo se pintan. El código de los archivos de `protected-surfaces.json` no se toca |

Lo que sigue son propuestas nuestras (clase (d) de CLAUDE.md §5). Valen mientras el operador no diga otra cosa:

| | Propuesta | Por qué |
|---|---|---|
| P-1 | Dos opciones, Claro y Oscuro. Sin «Automático» | Es lo que se ha pedido. «Automático» pondría en oscuro a quien no lo eligió |
| P-2 | El oscuro usa la paleta de la marca: fondo `#141900`, superficie `#1c220a`, letra `#fff9f2` | Ya la usan los temas oscuros del chat. Es un negro oliva; el fondo de Noche es un negro algo más azul |
| P-3 | En oscuro, el tema de chat Classic se ve como Ink. Un tema que la persona haya elegido se respeta | El tema elegido es suyo |
| P-4 | El interruptor está también en el pie de las páginas públicas | Ajustes solo lo ve quien ha entrado |
