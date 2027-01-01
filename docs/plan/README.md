# Qué manda hoy, y qué está cerrado

Esta carpeta tiene más de sesenta planes y órdenes, y varios se contradicen porque se escribieron con días de diferencia. Antes de abrir uno, mira aquí. Puesto al día el 31 de diciembre de 2026. El estado sale de lo que cada documento dice de sí mismo y de su informe en `docs/audit/`; no es una comprobación nueva.

## Manda, por este orden

1. `CLAUDE.md`, en la raíz.
2. Lo decidido por el operador: `docs/alpha/OPERATOR_DECISIONS.md` y, aquí, `DECISIONES_2026-12-16.md`, `DECISIONES_2026-12-26.md`, `DECISIONES_2026-12-27.md` y `DECISIONES_2027-01-01.md`.
3. `PROTOCOLO_MAESTRO.md`: reglas, método y qué se comprueba antes de cada PR.
4. `TOKEN_PROTOCOL.md`: cómo trabajar sin gastar de más.

## En marcha

| Plan | De qué va | Dónde se ve cómo va |
|---|---|---|
| `soberania/PROMPT_1_MENSAJES_SOBERANOS.md` | Los mensajes, sin XMTP, antes del **1 de febrero de 2027** | `docs/wire/STATUS.md`, `docs/wire/DIA_DEL_PASO.md` |
| `soberania/PROMPT_3_MOTOR_EN_RAILWAY.md` | El orden de trabajo de los mensajes desde el 1 de enero de 2027: el motor en Railway, con la mínima memoria. Las filas A… de `PROMPT_1` siguen valiendo | `docs/audit/VERIFICATION_2027-01-01_MOTOR_EN_RAILWAY.md` |
| `soberania/PROMPT_2_UNIFICADO.md`, que sustituye a `soberania/PROMPT_2_INFRAESTRUCTURA_SOBERANA.md` | Que la app siga en pie si desaparece una empresa, que cada pantalla se vea bien y que vaya rápida | `soberania/CUENTA_2.md`, `soberania/DEPENDENCIAS.md`, y el tablero `docs/audit/TABLERO_SOBERANIA-2` |
| `PROMPT_LIMPIEZA_Y_RENDIMIENTO.md` | Quitar lo que sobra y acelerar | `docs/cleanup/REGISTRO_LIMPIEZA.md` |
| `PROMPT_INTEGRACION_TOTAL.md`, con `RELEVO_OLAS_2026-12-16.md` | Las pantallas de los 300 diseños | `docs/design/INTEGRATION_MAP.md`, `docs/plan/fichas/` |
| `PROMPT_CHATS_VIVOS_2027-01-01.md` | Chats vivos: un trabajo por chat, que sigue con todo apagado. F1 a F5 escritas y apagadas; falta F0, la prueba con una clave real, y las personas | `docs/audit/VERIFICATION_2027-01-01_CHATS_VIVOS.md`, `docs/design/LIVING_CHATS.md` |
| `PROMPT_LOGO_DE_VIDRIO_Y_MODO_OSCURO_2027-01-01.md` | El logo en vidrio y el modo oscuro opcional | `docs/audit/VERIFICATION_2027-01-01_LOGO_DE_VIDRIO.md` (el logo) y `docs/audit/VERIFICATION_2027-01-01_MODO_OSCURO.md` |

Si algo choca con el plan de los mensajes, ese va primero: es el único con una fecha que no se mueve.

## De consulta: los planes de los que salen los de arriba

| Plan | Qué queda de él |
|---|---|
| `PROMPT_MOTOR_PROPIO_2026-12-27.md` | El diseño del motor. Lo que dejó abierto lo termina `soberania/PROMPT_1_MENSAJES_SOBERANOS.md` |
| `PROMPT_AUDITORIA_MOTOR_PROPIO_2026-12-27.md` | Los ataques al motor, con `docs/wire/ATAQUES.md` |
| `PROMPT_XMTP_PROPIO_2026-12-24.md` | El plan B, si el motor no llega |
| `PROMPT_PRIVACIDAD_TOTAL_2026-12-30.md` | Metadatos. La presencia está hecha: `docs/audit/VERIFICATION_2026-12-30_PRESENCIA_SIN_NOMBRAR.md` |
| `PROMPT_DOCUMENTO_SIN_BN254_2026-12-24.md` | Documento propio y claves: `docs/audit/VERIFICATION_2026-12-24_DOCUMENTO_Y_CLAVES.md` |
| `PROMPT_PAGOS_SOLVENCIA_Y_POSTCUANTICO.md` | Pruebas de solvencia: `docs/ADR/006-pruebas-de-solvencia-privada.md` |
| `PROMPT_PUERTA_INTERNA_SIN_AUDITORIA.md` | Vigente solo su §4, la puerta interna |
| `PROMPT_TESTFLIGHT_Y_LIQUID_GLASS.md`, `PROMPT_TIENDAS_Y_VERIFICACION_TOTAL.md` | iPhone y tiendas: `docs/audit/IOS/ESTADO.md`. La app de iPhone no está empezada |
| `PROMPT_MEJORAS_Y_ESCALA_2026-12-23.md`, `MEJORAS_100.md` | Mejoras sueltas: `MEJORAS/REGISTRO.md`. El rendimiento sigue en `PROMPT_LIMPIEZA_Y_RENDIMIENTO.md` |
| `ERRORES_ENTRE_PERSONAS.md` | El catálogo de fallos entre dos personas, con sus códigos E |
| `COMMUNITIES_V2.md` | La arquitectura de las comunidades |
| `MATRIZ_PROMPT_MAESTRO_2026-12-31.md` | Qué hay y qué falta, fase por fase |

## Con su informe

La orden se dio y hay un informe de lo que salió. Para saber qué hace hoy la app, lee el informe, no la orden.

| Orden | Informe |
|---|---|
| `PROMPT_ANADIR_DINERO.md` | `docs/audit/VERIFICATION_2026-12-30_DEPOSITOS_EN_CAMINO.md` y los tres de `ANADIR_DINERO` |
| `PROMPT_ANDROID_2026-12-30.md` | `docs/audit/VERIFICATION_2026-12-30_ANDROID.md` |
| `PROMPT_AVISOS_Y_LLAMADAS_MOVIL_CERRADO_2026-12-30.md` | `docs/audit/VERIFICATION_2026-12-30_SUENA_CERRADO.md` |
| `PROMPT_LLAMADAS_2026-12-24.md` y su continuación, `PROMPT_LLAMADAS_V2_2026-12-26.md` | `LLAMADAS/REGISTRO.md`, `docs/audit/VERIFICATION_2026-12-26_LLAMADAS_VOZ_Y_RED.md` |
| `PROMPT_LLAMADA_DE_GRUPO_2026-12-28.md` | `docs/audit/VERIFICATION_2026-12-28_LLAMADA_DE_GRUPO.md` |
| `PROMPT_LIQUID_GLASS_TOTAL_2026-12-26.md` | `docs/audit/VERIFICATION_2026-12-26_LIQUID_GLASS.md` |
| `PROMPT_LOGO_Y_VISIBILIDAD_2026-12-30.md` | `docs/audit/VERIFICATION_2026-12-30_LOGO_Y_VISIBILIDAD.md` |
| `PROMPT_PRODUCCION_Y_PORTADA_2026-12-28.md` | `docs/audit/VERIFICATION_2026-12-28_PORTADA_DOS_LADOS.md`, `docs/audit/PRODUCCION/` |
| `PROMPT_SEO_GEO_LEDGER_CHAT.md` | `docs/audit/VERIFICATION_2026-12-31_SEO_PAGINAS.md` |
| `PROMPT_SERVIDOR_PROPIO_OPTIMO.md`, `PROMPT_SERVIDOR_PROPIO_CIENCIA.md` | `docs/audit/VERIFICATION_2026-12-31_SERVIDOR_PROPIO_OPTIMO.md`, `docs/audit/VERIFICATION_2026-12-31_SERVIDOR_PROPIO_FLY.md` |
| `PROMPT_NUMERO_UNO.md` | `docs/audit/N1.md` |
| `PROMPT_ENJAMBRE.md` | `docs/audit/ENJAMBRE.md` |
| `PROMPT_100_ERRORES_2026-12-18.md` | `docs/audit/VERIFICATION_2026-12-18.md` |
| `PROMPT_MODERACION_Y_SOPORTE.md` | `docs/audit/VERIFICATION_2026-12-16_moderation.md` |
| `PROMPT_V8.md` | `docs/audit/VERIFICATION_2026-12-22.md` |
| `PROMPT_AUDITORIA_TOTAL_2026-12-24.md` y la que la sigue, `PROMPT_AUDITORIA_Y_MEJORA_TOTAL_2026-12-27.md` | `docs/audit/AUDITORIA_TOTAL/`, `docs/audit/VERIFICATION_2026-12-27_PRIMERA_TANDA.md` |
| `PROMPT_TODO_LO_QUE_FALTA_2026-12-17.md` | `docs/audit/VERIFICATION_2026-12-17_b1_pq_dm.md` y los de ese día |
| `PROMPT_STORIES.md` | Sin informe propio |

## Historia

No se siguen. Se conservan porque otros documentos o el código los citan: `MASTER_PLAN.md`, `MASTER_PROMPT_5_ESTRELLAS.md` (siguen vigentes sus controles de la Parte VII), `PRODUCT_GAP_TRIAGE_2026-12-09.md`, `RELEVO_ESTADO.md`, `REPORT_2026-11-19.md` y, en `prompts/`, `00-master.md`, `01-landing.md`, `02-render-alpha.md`, `03-scale-growth.md`, `04-docs.md`, `05-gates-protocol.md`, `06-single-source-of-truth.md`, `07-protocolo-maduro.md`, `08-errores-entre-personas.md`, `09-siguiente-fase.md`, `10-aztec-skills.md`, `11-verificacion-salud.md` (útil todavía como lista antes de subir), `12-relevo-3-cuentas.md`, `13-cuenta-1-mensajes.md`, `14-cuenta-2-servidor.md` y `15-cuenta-3-personas-y-dinero.md`.

## Un plan nuevo

Se apunta en esta página en el mismo PR; `test/unit/docs/plans-index.test.ts` lo pide. Cuando se cierra, pasa a «Con su informe». Si puede ser una fila más en uno que ya está en marcha, mejor esa fila que otro plan.
