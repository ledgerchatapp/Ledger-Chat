# What `npm run blind:real` gave on 1 January 2027

The two runs that `docs/research/WAKEUP_PRIVACY.md` §5 cites. Linux, 2 cores, Node 22.24. The captures (29 MB each) are not in the repository;
nothing in them has a seed, so a new run gives other figures of the same size.

## First run: half at one speed, half asking for 91 bytes on opening

14 days in 34 minutes, 64 clients. In this run the pairs were neighbours in the order of starting. SHA-256 of the capture: `0ee0f2dde423220498e302e4b2d70e2abfde0da732e56e5678a1a8fbd8187b9a`

```
== one: 416832 packets, 1002 wake-ups of 32 phones. Writes in each: [1], reads: [12], other packets: 0
   write leaves 5.4 ms after its time (99 in 100 before 18)
   read  leaves 12.4 ms after its time (99 in 100 before 51)
   alone, answers in 2 min                    found   1.6 %   p = 0.7693
   alone, answers in 10 min                   found   3.1 %   p = 0.7706
   alone, answers in 25 min                   found   3.1 %   p = 0.7242
   alone, answers in 2 min from the wake-up   found   6.2 %   p = 0.3282
   alone, answers in 10 min from the wake-up  found   6.2 %   p = 0.3200
   alone, answers in 25 min from the wake-up  found   6.2 %   p = 0.3236
   packets, answers in 2 min                  found   3.2 %   p = 1.0000
   packets, answers in 10 min                 found   3.2 %   p = 1.0000
   packets, answers in 25 min                 found   3.2 %   p = 1.0000
   packets, answers in 2 min from the wake-up found   3.2 %   p = 1.0000
   packets, answers in 10 min from the wake-up found   3.2 %   p = 1.0000
   packets, answers in 25 min from the wake-up found   3.2 %   p = 1.0000
   write late together                        found   0.0 %   p = 0.6782
   write late, then the other                 found   3.1 %   p = 0.7656
   read late together                         found  15.6 %   p = 0.0501
   read late, then the other                  found   3.1 %   p = 0.7411
   PAID FOR 16 LOOKS: p = 0.2613   best look found 15.6 %, chance 3.2 %

== asks: 426591 packets, 1002 wake-ups of 32 phones. Writes in each: [1], reads: [12], other packets: 9759
   write leaves 5.4 ms after its time (99 in 100 before 18)
   read  leaves 12.2 ms after its time (99 in 100 before 50)
   alone, answers in 2 min                    found   3.1 %   p = 0.7762
   alone, answers in 10 min                   found  12.5 %   p = 0.0475
   alone, answers in 25 min                   found  43.8 %   p = 0.0001
   alone, answers in 2 min from the wake-up   found  28.1 %   p = 0.0001
   alone, answers in 10 min from the wake-up  found  71.9 %   p = 0.0001
   alone, answers in 25 min from the wake-up  found  78.1 %   p = 0.0001
   packets, answers in 2 min                  found   0.0 %   p = 0.9701
   packets, answers in 10 min                 found  12.5 %   p = 0.1244
   packets, answers in 25 min                 found  40.6 %   p = 0.0001
   packets, answers in 2 min from the wake-up found  12.5 %   p = 0.0006
   packets, answers in 10 min from the wake-up found  71.9 %   p = 0.0001
   packets, answers in 25 min from the wake-up found  78.1 %   p = 0.0001
   write late together                        found   3.1 %   p = 0.5438
   write late, then the other                 found   0.0 %   p = 0.6470
   read late together                         found   3.1 %   p = 0.1192
   read late, then the other                  found  12.5 %   p = 0.2171
   PAID FOR 16 LOOKS: p = 0.0001   best look found 78.1 %, chance 3.2 %
```

## The rule, written at 19:06, before the second run (it started at 19:10)

```
2027-01-01T19:06:50+02:00  Escrito ANTES de reunir los datos de la segunda prueba.
Origen: en la primera, con una sola velocidad, la prueba «read late together» dio p = 0,0501 (1 de 16 pruebas; p = 0,26 al corregir).
Hipotesis: dos telefonos que hablan entre si leen con retrasos parecidos en el mismo despertar.
Datos nuevos: 64 telefonos, los 64 a una velocidad, parejas sorteadas, 14 jornadas.
Decision: una sola prueba, «read late together», las dos mitades juntas. Si p < 0,05 se da por fuga y se dice. Si no, se da por suerte.
```

## Second run: 64 clients at one speed, pairs drawn

SHA-256 of the capture: `31f557220f3a9e8f49d720b17640e1c93797d431df42a5df911cb79708b75575`. The rule asks for one line of the last block, «read late together»: p = 0.2624. It was luck.

```
== one: 416832 packets, 1002 wake-ups of 32 phones. Writes in each: [1], reads: [12], other packets: 0
   write leaves 5.5 ms after its time (99 in 100 before 18)
   read  leaves 12.4 ms after its time (99 in 100 before 50)
   alone, answers in 2 min                    found   9.4 %   p = 0.7582
   alone, answers in 10 min                   found   6.2 %   p = 0.7241
   alone, answers in 25 min                   found   0.0 %   p = 0.7914
   alone, answers in 2 min from the wake-up   found   3.1 %   p = 0.4427
   alone, answers in 10 min from the wake-up  found   4.7 %   p = 0.4284
   alone, answers in 25 min from the wake-up  found   3.1 %   p = 0.4886
   packets, answers in 2 min                  found   3.2 %   p = 1.0000
   packets, answers in 10 min                 found   3.2 %   p = 1.0000
   packets, answers in 25 min                 found   3.2 %   p = 1.0000
   packets, answers in 2 min from the wake-up found   3.2 %   p = 1.0000
   packets, answers in 10 min from the wake-up found   3.2 %   p = 1.0000
   packets, answers in 25 min from the wake-up found   3.2 %   p = 1.0000
   write late together                        found   6.2 %   p = 0.0691
   write late, then the other                 found   0.0 %   p = 0.9904
   read late together                         found   3.1 %   p = 0.1219
   read late, then the other                  found   0.0 %   p = 0.4980
   PAID FOR 16 LOOKS: p = 0.3690   best look found 9.4 %, chance 3.2 %

== one: 416832 packets, 1002 wake-ups of 32 phones. Writes in each: [1], reads: [12], other packets: 0
   write leaves 5.5 ms after its time (99 in 100 before 18)
   read  leaves 12.4 ms after its time (99 in 100 before 51)
   alone, answers in 2 min                    found   0.0 %   p = 0.3426
   alone, answers in 10 min                   found   3.1 %   p = 0.2415
   alone, answers in 25 min                   found   3.1 %   p = 0.1240
   alone, answers in 2 min from the wake-up   found   3.1 %   p = 0.5070
   alone, answers in 10 min from the wake-up  found   3.1 %   p = 0.9219
   alone, answers in 25 min from the wake-up  found   6.2 %   p = 0.8448
   packets, answers in 2 min                  found   3.2 %   p = 1.0000
   packets, answers in 10 min                 found   3.2 %   p = 1.0000
   packets, answers in 25 min                 found   3.2 %   p = 1.0000
   packets, answers in 2 min from the wake-up found   3.2 %   p = 1.0000
   packets, answers in 10 min from the wake-up found   3.2 %   p = 1.0000
   packets, answers in 25 min from the wake-up found   3.2 %   p = 1.0000
   write late together                        found   0.0 %   p = 0.5281
   write late, then the other                 found   6.2 %   p = 0.9088
   read late together                         found   0.0 %   p = 0.5991
   read late, then the other                  found   6.2 %   p = 0.7104
   PAID FOR 16 LOOKS: p = 0.5922   best look found 6.2 %, chance 3.2 %

== the two halves together, one look at a time
   alone, answers in 2 min                    p = 0.6095
   alone, answers in 10 min                   p = 0.5053
   alone, answers in 25 min                   p = 0.4488
   alone, answers in 2 min from the wake-up   p = 0.4437
   alone, answers in 10 min from the wake-up  p = 0.4423
   alone, answers in 25 min from the wake-up  p = 0.5072
   packets, answers in 2 min                  p = 1.0000
   packets, answers in 10 min                 p = 1.0000
   packets, answers in 25 min                 p = 1.0000
   packets, answers in 2 min from the wake-up p = 1.0000
   packets, answers in 10 min from the wake-up p = 1.0000
   packets, answers in 25 min from the wake-up p = 1.0000
   write late together                        p = 0.1404
   write late, then the other                 p = 0.9933
   read late together                         p = 0.2624
   read late, then the other                  p = 0.6509
```
