# Lo que se ha intentado contra nuestro motor

Desde el 1 de enero de 2027 hay una sola lista, con el motor: [`docs/wire/ATAQUES.md` en Ledger-Chat-Wire](https://github.com/ledgerchatapp/Ledger-Chat-Wire/blob/main/docs/wire/ATAQUES.md). Un ataque nuevo, o un cambio en uno de estos, se apunta allí, también si se prueba desde la app.

**Hoy:** los 22 están intentados. En el motor aguantan 20, y 2 se quedan a medias (W7 y W19). El W3, un servidor que calla que un dispositivo se dio de baja, lo cierra el registro de cuentas, y desde el 1 de enero de 2027 la app lo usa si se construye con su llave (`test/wire/log.test.ts`). Es una revisión nuestra: no sustituye a la de alguien de fuera.

Los tres que se prueban desde la app (W16, W17 y W22), con el motor compilado:

```bash
scripts/wire/source.sh && cd wire/engine && cargo build --release -p wire-app --features host && cargo build --release -p wire-sim --features door && cd ../..
npx vitest run test/wire/attacks.test.ts
```

Lo que encontraron en la app está en `docs/audit/VERIFICATION_2026-12-31_ATAQUES_PENDIENTES.md`.
