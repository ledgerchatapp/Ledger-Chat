/*
 * When does your phone wake up, and what does that say? (docs/research/WAKEUP_PRIVACY.md)
 *
 *   gcc -O3 -march=native -o /tmp/presence scripts/blind/presence.c -lm && /tmp/presence [runs]     (20 runs: 20 minutes)
 *
 * What the attacker sees, per device and per minute: 0 nothing, 1 a wake-up, 2 the phone exchanging rounds at full speed.
 * It is what our own mailbox server sees in the requests, and what whoever watches the network sees. It must name each
 * person's correspondent out of 255.
 *
 * Version 2, 1 January 2027. The version of 24 December is kept below as it was (`december`) so that its figures can be
 * attacked again. It had three faults, and this file measures each of them:
 *   1. An application open at full speed never received a message at full speed: the answer always waited for the wake-up.
 *   2. The human changed with the design: the best row also assumed that people answer 25 minutes later.
 *   3. The attack looked at the minutes of a session and not at the moment it starts, which is where the answer is.
 *
 * It is a simulation. Its numbers are worth what its model is worth, and every parameter is below.
 */
#include <math.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

enum { DAY = 1440, MAX_DAYS = 90, USERS = 256, PERIOD = 20 };

typedef struct {
  double opens;     /* times a day a person opens the application with nothing waiting */
  double session;   /* mean minutes a session lasts */
  double convs;     /* conversations a day in each pair: 2i talks to 2i+1 */
  double turns;     /* mean turns in one */
  double answer;    /* chance of answering */
  double notice;    /* mean minutes from the notification to opening the application */
  int from, to;     /* hours awake */
} Life;

typedef enum { PUSH, TWO_SPEEDS, ONE_SPEED, DECEMBER } Mode;
typedef struct {
  const char *name;
  Mode mode;
  double linger, decoys;   /* minutes of full speed after closing; sessions a day with nobody there */
  int reads;               /* rounds read at each wake-up, always the same number */
  double deliver;          /* share of the wake-ups the platform lets through */
  double deliver_used;     /* the same when the application was used in the last hour; 0 = no difference */
  int when_open;           /* an open application never misses its wake-up */
  int shared;              /* hours a day when the timetable has a wake-up every minute, for everybody */
  int december;            /* DECEMBER only: 0 opened, 1 linger, 2 decoys, 3 "one read per wake-up" */
} Design;

static uint64_t s0, s1;
static inline uint64_t rnd(void) { uint64_t x = s0, y = s1; s0 = y; x ^= x << 23; s1 = x ^ y ^ (x >> 17) ^ (y >> 26); return s1 + y; }
static inline double uni(void) { return (double)(rnd() >> 11) * 0x1.0p-53; }
static inline double expo(double m) { double u = uni(); return -m * log(u > 1e-300 ? u : 1e-300); }
static int poisson1(double lam) { double l = exp(-lam), p = 1; int k = 0; do { k++; p *= uni(); } while (p > l); return k - 1; }
static int poisson(double lam) { int k = 0; for (; lam > 30; lam -= 30) k += poisson1(30); return k + poisson1(lam); }
static void seed(int s) { s0 = 0x243F6A8885A308D3ull ^ (uint64_t)(s + 1) * 0x9E3779B97F4A7C15ull; s1 = 0x13198A2E03707344ull + s; for (int i = 0; i < 8; i++) rnd(); }

static int T;                                 /* minutes in the run */
static uint8_t *seen_, *person_, *tick_;      /* what the attacker sees; the person is there; the device wakes */
static inline uint8_t *S(int u) { return seen_ + (size_t)u * T; }
static inline uint8_t *P(int u) { return person_ + (size_t)u * T; }
static inline uint8_t *K(int u) { return tick_ + (size_t)u * T; }
static double wait_sum, wait_n; static int wait_hist[DAY + 1];
static void waited(int m) { wait_sum += m; wait_n++; wait_hist[m > DAY ? DAY : m]++; }

/* The timetable: a function of the clock and of nothing else. Shared hours are 13:00 and 21:00. */
static inline int on_timetable(const Design *d, int t) {
  int h = (t / 60) % 24;
  if ((d->shared > 0 && h == 21) || (d->shared > 1 && h == 13)) return 1;
  return t % PERIOD == 0;
}
static inline int awake(const Life *L, int t) { int h = (t / 60) % 24; return h >= L->from && h < L->to; }

static void session(const Life *L, const Design *d, int u, int at, int person) {
  uint8_t *s = S(u), *p = P(u);
  int n = (int)(expo(L->session) + 1), i = 0;
  for (; i < n && at + i < T; i++) { if (d->mode != ONE_SPEED) s[at + i] = 2; if (person) p[at + i] = 1; }
  if (d->mode == TWO_SPEEDS && d->linger > 0) { int m = (int)expo(d->linger); for (; m-- > 0 && at + i < T; i++) s[at + i] = 2; }
}

static int by_time(const void *a, const void *b) { return *(const int *)a - *(const int *)b; }

static void simulate(const Life *L, const Design *d, int days) {
  T = days * DAY;
  memset(seen_, 0, (size_t)USERS * T); memset(person_, 0, (size_t)USERS * T); memset(tick_, 0, (size_t)USERS * T);
  for (int u = 0; u < USERS; u++) {
    for (int i = poisson(L->opens * days); i > 0; i--) { int t = (int)(uni() * T); if (awake(L, t)) session(L, d, u, t, 1); }
    for (int i = poisson(d->decoys * days); i > 0; i--) session(L, d, u, (int)(uni() * T), 0);
    if (d->mode == PUSH) continue;
    int last = -DAY;
    for (int t = 0; t < T; t++) {
      if (P(u)[t]) last = t;
      if (on_timetable(d, t)) K(u)[t] = uni() < (d->deliver_used > 0 && t - last <= 60 ? d->deliver_used : d->deliver);
    }
  }
  static int start[8192];
  for (int a = 0; a < USERS; a += 2) {
    int n = poisson(L->convs * days); if (n > 8192) n = 8192;
    for (int i = 0; i < n; i++) start[i] = (int)(uni() * T);
    qsort(start, n, sizeof *start, by_time);
    for (int i = 0; i < n; i++) {
      int t = start[i], who = a + (int)(rnd() & 1);
      if (!awake(L, t)) continue;
      for (int k = 1 + poisson(L->turns); k > 0 && t < T; k--) {
        int you = who ^ 1, got;
        session(L, d, who, t, 1);
        if (d->mode == PUSH) { if (!S(you)[t]) S(you)[t] = 1; got = t; }
        else if (d->mode == TWO_SPEEDS) {
          for (got = t; got < T && S(you)[got] != 2 && !K(you)[got]; got++) ;
        } else {
          /* One speed: the message leaves at the sender's next wake-up, and again at each one until it is answered for. A
             wake-up writes, waits for the round to close and reads the last `reads` rounds, so both can share one. */
          int wrote = -DAY;
          for (got = t + 1; got < T; got++) {
            if (!on_timetable(d, got)) continue;
            if (K(who)[got] || (d->when_open && P(who)[got])) wrote = got;
            if ((K(you)[got] || (d->when_open && P(you)[got])) && wrote > got - d->reads * PERIOD) break;
          }
        }
        if (got >= T) break;
        waited(got - t);
        if (uni() >= L->answer) break;
        t = got + 1 + (int)expo(P(you)[got] ? 2.0 : L->notice);   /* in the conversation already, or called to it */
        who = you;
      }
    }
  }
  if (d->mode != PUSH)
    for (int u = 0; u < USERS; u++)
      for (int t = 0; t < T; t++)
        if (!S(u)[t] && (K(u)[t] || (d->when_open && on_timetable(d, t) && P(u)[t]))) S(u)[t] = 1;
}

/* The model of 24 December 2026, unchanged: who answers, when, and the minutes of full speed. */
static void december(const Life *L, const Design *d, int days) {
  T = days * DAY;
  const int v = d->december;
  memset(seen_, 0, (size_t)USERS * T);
#define SESSION(u, at) do { int n_ = (int)(expo(L->session) + 1), at_ = (at); for (int i_ = 0; i_ < n_ && at_ + i_ < T; i_++) S(u)[at_ + i_] = 2; } while (0)
  for (int u = 0; u < USERS; u++) for (int t = 0; t < T; t += PERIOD) S(u)[t] = 1;
  for (int u = 0; u < USERS; u++) {
    for (int i = poisson(L->opens * days); i > 0; i--) { int t = (int)(uni() * T); if (awake(L, t)) SESSION(u, t); }
    if (v >= 2) for (int i = poisson(d->decoys * days); i > 0; i--) SESSION(u, (int)(uni() * T));
  }
  for (int a = 0; a < USERS; a += 2)
    for (int c = poisson(L->convs * days); c > 0; c--) {
      int t = (int)(uni() * T);
      if (!awake(L, t)) continue;
      int who = a + (int)(rnd() & 1);
      for (int k = 1 + poisson(L->turns); k > 0 && t < T; k--) {
        SESSION(who, t);
        int next = (t / PERIOD + 1) * PERIOD;
        if (next >= T) break;
        waited(next - t);
        if (uni() >= L->answer) break;
        t = v == 3 ? next + (int)expo(25.0) : next + (int)(uni() * 2);
        who ^= 1;
      }
    }
#undef SESSION
  if (v >= 1)
    for (int u = 0; u < USERS; u++)
      for (int t = 1; t < T; t++)
        if (S(u)[t - 1] == 2 && S(u)[t] != 2) { int n = (int)expo(d->linger); for (int i = 0; i < n && t + i < T; i++) S(u)[t + i] = 2; t += n; }
}

/* ---------------------------------------------------------------- the attacks */

static int truth[USERS], chance_truth[USERS];   /* the real pairs, and pairs drawn at random: there is nothing to find */
static void draw_pairs(void) {
  int p[USERS];
  for (int i = 0; i < USERS; i++) { truth[i] = i ^ 1; p[i] = i; }
  for (int i = USERS - 1; i > 0; i--) { int j = (int)(rnd() % (uint64_t)(i + 1)), x = p[i]; p[i] = p[j]; p[j] = x; }
  for (int i = 0; i < USERS; i += 2) { chance_truth[p[i]] = p[i + 1]; chance_truth[p[i + 1]] = p[i]; }
}
static double M[USERS][USERS], N[USERS][USERS];
/* Share of people whose correspondent comes first. A tie is worth what guessing among the tied is worth. */
static double first(double m[USERS][USERS], const int *of) {
  double right = 0;
  for (int u = 0; u < USERS; u++) {
    int above = 0, ties = 1; const double x = m[u][of[u]];
    for (int v = 0; v < USERS; v++) if (v != u && v != of[u]) { above += m[u][v] > x; ties += m[u][v] == x; }
    if (!above) right += 1.0 / ties;
  }
  return 100 * right / USERS;
}
/* `minutes`: the ten attacks of December. `starts`: the new ones. Each keeps the attempt that did best, which is more
   than an attacker could know to do, and `*_floor` is the same hindsight when there is nothing to find. */
typedef struct { double minutes, minutes_floor, starts, starts_floor; } Result;
static inline void keep(double m[USERS][USERS], double *best, double *floor) {
  double a = first(m, truth), b = first(m, chance_truth);
  if (a > *best) *best = a;
  if (b > *floor) *floor = b;
}
/* Who wrote first is not known, so both directions are added. */
static void both_ways(void) { for (int u = 0; u < USERS; u++) for (int v = 0; v < USERS; v++) N[u][v] = M[u][v] + M[v][u]; }

static uint64_t *bits, *smear;
static inline int count(const uint64_t *x, int w) { int n = 0; for (int i = 0; i < w; i++) n += __builtin_popcountll(x[i]); return n; }

static void attack_minutes(Result *r) {
  static const int lag[] = { 0, 2, 10, 30, 60 };
  const int w = (T + 63) / 64;
  for (int view = 0; view < 2; view++) {
    double n[USERS], dens[USERS];
    memset(bits, 0, (size_t)USERS * w * 8);
    for (int u = 0; u < USERS; u++) {
      uint64_t *b = bits + (size_t)u * w; const uint8_t *s = S(u);
      for (int t = 0; t < T; t++) if (view ? s[t] == 2 : s[t] != 0) b[t >> 6] |= 1ull << (t & 63);
      n[u] = count(b, w);
    }
    memcpy(smear, bits, (size_t)USERS * w * 8);
    for (int l = 0, done = 0; l < 5; l++) {
      for (; done < lag[l]; done++)
        for (int v = 0; v < USERS; v++) { uint64_t *o = smear + (size_t)v * w; for (int i = 0; i < w; i++) o[i] |= o[i] >> 1 | (i + 1 < w ? o[i + 1] << 63 : 0); }
      for (int v = 0; v < USERS; v++) dens[v] = (double)count(smear + (size_t)v * w, w) / T;
      for (int u = 0; u < USERS; u++) {
        const uint64_t *a = bits + (size_t)u * w;
        for (int v = 0; v < USERS; v++) {
          const uint64_t *o = smear + (size_t)v * w; int c = 0; const double e = n[u] * dens[v];
          for (int i = 0; i < w; i++) c += __builtin_popcountll(a[i] & o[i]);
          M[u][v] = e < 1e-9 ? 0 : (c - e) / sqrt(e);
        }
      }
      keep(M, &r->minutes, &r->minutes_floor);
    }
  }
}

static int *begins[USERS], n_begins[USERS];
static float *expect;
static void attack_starts(Result *r, int starts_only_open) {
  static const double tau[] = { 2, 10, 25 };
  for (int u = 0; u < USERS; u++) {
    const uint8_t *s = S(u); int n = 0;
    for (int t = 1; t < T; t++) if (starts_only_open ? (s[t] == 2 && s[t - 1] != 2) : (s[t] && !s[t - 1])) begins[u][n++] = t;
    n_begins[u] = n;
  }
  /* After each time u begins, how likely is an answer at minute t? It fades with tau, counting from the message itself or
     from the next wake-up. Then: do v's beginnings fall where u's predict them, more than everybody else's do? Comparing
     with everybody else takes out the hours of the day and the timetable, which are the same for all. */
  for (int k = 0; k < 6; k++) {
    const double fade = exp(-1 / tau[k % 3]);
    for (int u = 0; u < USERS; u++) {
      double now = 0, held = 0, mean = 0, sq = 0, sum[USERS]; long n = 0;
      for (int t = 0, j = 0; t < T; t++) {
        now *= fade;
        if (k >= 3 && t % PERIOD == 0) { now += held; held = 0; }
        expect[t] = (float)now;
        for (; j < n_begins[u] && begins[u][j] == t; j++) { if (k >= 3) held += 1; else now += 1; }
      }
      for (int v = 0; v < USERS; v++) {
        sum[v] = 0; if (v == u) continue;
        for (int i = 0; i < n_begins[v]; i++) { const double x = expect[begins[v][i]]; sum[v] += x; sq += x * x; }
        mean += sum[v]; n += n_begins[v];
      }
      if (n) { mean /= n; sq = sq / n - mean * mean; }
      for (int v = 0; v < USERS; v++) M[u][v] = n && sq > 1e-12 && n_begins[v] ? (sum[v] - n_begins[v] * mean) / sqrt(sq * n_begins[v]) : 0;
    }
    both_ways();
    keep(N, &r->starts, &r->starts_floor);
  }
}

/* The third look: in each period, was the device there? What is left after taking out the hour and how busy each person is
   is compared between two people, in the same period and in the next one. It is the attack for a timetable with holes. */
static float *left;
static void attack_presence(Result *r, int view) {
  const int q = T / PERIOD;
  double rate[USERS], all = 0; static double hour[MAX_DAYS * DAY / PERIOD];
  memset(hour, 0, sizeof hour);
  for (int u = 0; u < USERS; u++) {
    rate[u] = 0;
    for (int i = 0; i < q; i++) {
      int x = 0;
      if (view) { for (int t = i * PERIOD; t < (i + 1) * PERIOD && !x; t++) x = S(u)[t] == 2; } else x = S(u)[i * PERIOD] != 0;
      left[(size_t)u * q + i] = (float)x; rate[u] += x; hour[i] += x;
    }
    all += rate[u]; rate[u] /= q;
  }
  all /= (double)USERS * q;
  if (all < 1e-9) return;
  static double size[USERS];
  for (int u = 0; u < USERS; u++) {
    size[u] = 0;
    for (int i = 0; i < q; i++) { float *x = left + (size_t)u * q + i; *x -= (float)(rate[u] * hour[i] / USERS / all); size[u] += *x * *x; }
  }
  for (int k = 0; k < 3; k++) {
    for (int u = 0; u < USERS; u++) {
      const float *a = left + (size_t)u * q;
      for (int v = 0; v < USERS; v++) {
        const float *b = left + (size_t)v * q; float same = 0, next = 0;
        if (k != 1) for (int i = 0; i < q; i++) same += a[i] * b[i];
        if (k != 0) for (int i = 0; i + 1 < q; i++) next += a[i] * b[i + 1];
        const double z = sqrt(size[u] * size[v]);
        M[u][v] = z > 1e-6 ? ((k != 1 ? same / 2 : 0) + (k != 0 ? next : 0)) / z : 0;
      }
    }
    both_ways();
    keep(N, &r->starts, &r->starts_floor);
  }
}

/* ---------------------------------------------------------------- the tables */

typedef struct { double mean, se; } Stat;
typedef struct { Stat minutes, minutes_floor, starts, starts_floor; double wait, p95, fast; } Row;
static Stat stat(const double *x, int n) {
  double m = 0, v = 0;
  for (int i = 0; i < n; i++) m += x[i] / n;
  for (int i = 0; i < n; i++) v += (x[i] - m) * (x[i] - m);
  return (Stat){ m, n > 1 ? sqrt(v / (n - 1) / n) : 0 };
}
static Row run(const Life *L, const Design *d, int days, int runs) {
  static double x[4][1000];
  Row o = { 0 }; long fast = 0;
  wait_sum = wait_n = 0; memset(wait_hist, 0, sizeof wait_hist);
  for (int s = 0; s < runs; s++) {
    Result r = { 0 };
    seed(s);
    if (d->mode == DECEMBER) december(L, d, days); else simulate(L, d, days);
    draw_pairs();
    attack_minutes(&r);
    for (int view = 0; view < 2; view++) { attack_starts(&r, view); attack_presence(&r, view); }
    x[0][s] = r.minutes; x[1][s] = r.minutes_floor; x[2][s] = r.starts; x[3][s] = r.starts_floor;
    for (size_t i = 0; i < (size_t)USERS * T; i++) fast += seen_[i] == 2;
  }
  o.minutes = stat(x[0], runs); o.minutes_floor = stat(x[1], runs); o.starts = stat(x[2], runs); o.starts_floor = stat(x[3], runs);
  o.fast = (double)fast / ((double)USERS * days * runs);
  o.wait = wait_n > 0 ? wait_sum / wait_n : 0;
  double seen = 0; for (int i = 0; i <= DAY; i++) { seen += wait_hist[i]; if (seen * 20 >= wait_n * 19) { o.p95 = i; break; } }
  return o;
}

/* Battery: MODELLED, never measured. The LTE radio of Huang et al. (MobiSys 2012) on 11.5 Wh: 0.31 J to wake it, 1.06 W
   while it is up, which is until 11.6 s after the last byte, and 0.0025 J/KB. At full speed a round every 2 s never lets
   it sleep. Sizes from lib/blind/wire.ts: 3,860 bytes a round written and read. */
static const double ROUND_KB = 3860.0 / 1024, GAP_S = 4;
static double wake_joules(int reads) { return 0.31 + (GAP_S + 11.6) * 1.06 + (ROUND_KB + (reads - 1) * 2792.0 / 1024) * 0.0025; }
static double battery(double wakes, int reads, double fast_min) { return 100 * (wakes * wake_joules(reads) + fast_min * 60 * 1.06 + fast_min * 30 * ROUND_KB * 0.0025) / (11.5 * 3600); }
static double wakes_a_day(const Design *d) { int n = 0; for (int t = 0; t < DAY; t++) n += on_timetable(d, t); return n; }
static const char *pm(Stat s) { static char b[8][24]; static int i; char *o = b[i++ & 7]; snprintf(o, 24, "%.1f±%.1f", s.mean, s.se); return o; }

int main(int argc, char **argv) {
  const int runs = argc > 1 ? atoi(argv[1]) : 5, few = (runs + 1) / 2;
  const Life L = { .opens = 25, .session = 2.5, .convs = 4, .turns = 5, .answer = 0.75, .notice = 5, .from = 7, .to = 24 };
  const size_t all = (size_t)USERS * MAX_DAYS * DAY;
  seen_ = malloc(all); person_ = malloc(all); tick_ = malloc(all); bits = malloc(all / 8 + 8 * USERS); smear = malloc(all / 8 + 8 * USERS);
  expect = malloc((size_t)MAX_DAYS * DAY * sizeof *expect); left = malloc(all / PERIOD * sizeof *left);
  for (int u = 0; u < USERS; u++) begins[u] = malloc((size_t)MAX_DAYS * DAY / 2 * sizeof(int) + 64);
  setvbuf(stdout, NULL, _IOLBF, 0);

  printf("# Who is my correspondent? %d people. Chance: %.2f %%. %d runs of 14 days, %d of 90. Percent of people found.\n", USERS, 100.0 / (USERS - 1), runs, few);

  printf("\n## 1. The designs of 24 December, as they were, attacked again.\n%-34s %10s %10s %10s %10s %10s\n", "", "then, 14", "now, 14", "floor", "now, 90", "floor");
  const Design dec[] = {
    { "schedule + app opened", DECEMBER, 20, 25, 1, 1, 0, 0, 0, 0 }, { "+ linger after closing", DECEMBER, 20, 25, 1, 1, 0, 0, 0, 1 },
    { "+ decoy sessions", DECEMBER, 20, 25, 1, 1, 0, 0, 0, 2 }, { "+ one read per wake-up", DECEMBER, 20, 25, 1, 1, 0, 0, 0, 3 },
  };
  for (size_t i = 0; i < sizeof dec / sizeof *dec; i++) {
    Row a = run(&L, &dec[i], 14, runs), b = run(&L, &dec[i], 90, few);
    printf("%-34s %10s %10s %10s %10s %10s   full speed %.1f h/day, battery %.0f %%/day\n", dec[i].name, pm(a.minutes), pm(a.starts), pm(a.starts_floor), pm(b.starts), pm(b.starts_floor), a.fast / 60, battery(72, 1, a.fast));
  }

  printf("\n## 2. The same people in every design, and an open application that receives at full speed. Best of all attacks.\n");
  printf("%-34s %10s %10s %10s %10s %9s %9s %7s %6s\n", "", "14 days", "floor", "90 days", "floor", "full spd", "battery", "wait", "95 %");
  const Design now[] = {
    { "today's messengers", PUSH, 0, 0, 1, 1, 0, 0, 0, 0 },
    { "timetable, full speed when open", TWO_SPEEDS, 0, 0, 1, 1, 0, 0, 0, 0 },
    { "+ linger after closing", TWO_SPEEDS, 20, 0, 1, 1, 0, 0, 0, 0 },
    { "+ decoy sessions", TWO_SPEEDS, 20, 25, 1, 1, 0, 0, 0, 0 },
    { "one speed", ONE_SPEED, 0, 0, 6, 1, 0, 0, 0, 0 },
    { "one speed, two shared hours", ONE_SPEED, 0, 0, 6, 1, 0, 0, 2, 0 },
  };
  for (size_t i = 0; i < sizeof now / sizeof *now; i++) {
    Row a = run(&L, &now[i], 14, runs), b = run(&L, &now[i], 90, few);
    Stat x = a.starts.mean > a.minutes.mean ? a.starts : a.minutes, y = b.starts.mean > b.minutes.mean ? b.starts : b.minutes;
    Stat fx = a.starts_floor.mean > a.minutes_floor.mean ? a.starts_floor : a.minutes_floor, fy = b.starts_floor.mean > b.minutes_floor.mean ? b.starts_floor : b.minutes_floor;
    /* Today's messengers keep one connection open and not a round every two seconds: this model says nothing of them. */
    char cost[16]; snprintf(cost, sizeof cost, now[i].mode == PUSH ? "-" : "%.1f %%", battery(wakes_a_day(&now[i]), now[i].reads, a.fast));
    printf("%-34s %10s %10s %10s %10s %6.1f h %9s %5.1f m %4.0f m\n", now[i].name, pm(x), pm(fx), pm(y), pm(fy), a.fast / 60, cost, a.wait, a.p95);
  }

  printf("\n## 3. Does it depend on how fast people answer? 14 days.\n%-34s %10s %10s %10s\n", "mean minutes to answer", "1", "5", "25");
  for (int i = 1; i <= 4; i++) {
    printf("%-34s", now[i].name);
    for (int k = 0; k < 3; k++) { Life h = L; h.notice = (double[]){ 1, 5, 25 }[k]; Row a = run(&h, &now[i], 14, few); printf(" %10s", pm(a.starts.mean > a.minutes.mean ? a.starts : a.minutes)); }
    printf("\n");
  }

  printf("\n## 4. One speed on a platform that drops wake-ups. 90 days.\n%-46s %10s %10s %8s %8s\n", "", "attack", "floor", "wait", "95 %");
  const Design plat[] = {
    { "2 of 3 arrive, at random, 1 round read", ONE_SPEED, 0, 0, 1, 0.67, 0, 0, 0, 0 },
    { "2 of 3 arrive, at random, 6 rounds read", ONE_SPEED, 0, 0, 6, 0.67, 0, 0, 0, 0 },
    { "1 of 3 arrive, at random, 1 round read", ONE_SPEED, 0, 0, 1, 0.33, 0, 0, 0, 0 },
    { "1 of 3 arrive, at random, 6 rounds read", ONE_SPEED, 0, 0, 6, 0.33, 0, 0, 0, 0 },
    { "1 of 3, but none is missed with the app open", ONE_SPEED, 0, 0, 6, 0.33, 0, 1, 0, 0 },
    { "1 of 3, and 9 of 10 after using the app", ONE_SPEED, 0, 0, 6, 0.33, 0.9, 0, 0, 0 },
    { "1 of 10, and 9 of 10 after using the app", ONE_SPEED, 0, 0, 6, 0.1, 0.9, 0, 0, 0 },
  };
  for (size_t i = 0; i < sizeof plat / sizeof *plat; i++) {
    Row a = run(&L, &plat[i], 90, few);
    printf("%-46s %10s %10s %6.0f m %6.0f m\n", plat[i].name, pm(a.starts.mean > a.minutes.mean ? a.starts : a.minutes), pm(a.starts_floor.mean > a.minutes_floor.mean ? a.starts_floor : a.minutes_floor), a.wait, a.p95);
  }

  /* The case that should leak, to know that the attack can see it: almost nobody opens the application, and almost nothing
     arrives unless they do. It is condition 4 of the document, broken on purpose. */
  {
    const Design bad = { "1 of 50, all after use, people who open it once", ONE_SPEED, 0, 0, 6, 0.02, 1, 1, 0, 0 };
    Life h = L; h.opens = 1;
    Row a = run(&h, &bad, 90, few);
    printf("%-46s %10s %10s %6.0f m %6.0f m\n", bad.name, pm(a.starts.mean > a.minutes.mean ? a.starts : a.minutes), pm(a.starts_floor.mean > a.minutes_floor.mean ? a.starts_floor : a.minutes_floor), a.wait, a.p95);
  }

  printf("\n## 5. Battery of one speed, by period, writing and reading in one wake-up (modelled).\n");
  for (int i = 0; i < 6; i++) { int p = (int[]){ 5, 10, 15, 20, 30, 60 }[i]; printf("%3d min: %4d wake-ups, %5.2f %%/day, %4.0f KB/day\n", p, DAY / p, battery((double)DAY / p, 6, 0), DAY / p * (ROUND_KB + 5 * 2792.0 / 1024)); }
  return 0;
}
