/*
 * The arithmetic of the librarians' own voices: a handful of loops that WebAssembly does four or sixteen
 * numbers at a time. What is done with them is in model.ts. scripts/own-voice.py compiles this file twice:
 * with the "relaxed" instructions, which newer browsers have and which are several times faster on a phone,
 * and without. No library, no allocation: every address comes from model.ts.
 *
 * Weights are kept in groups of eight rows, so that one group goes through the processor in one stream.
 */
#include <wasm_simd128.h>

typedef signed char i8;
typedef unsigned char u8;
typedef v128_t V;
#define API(name) __attribute__((export_name(#name))) name
#define FOR(i, n) for (int i = 0; i < (n); i++)
#define at(p) wasm_v128_load(p)
#define put(p, v) wasm_v128_store(p, v)
#define all(x) wasm_f32x4_splat(x)
#define mul wasm_f32x4_mul
#define add wasm_f32x4_add
#define sub wasm_f32x4_sub
#ifdef __wasm_relaxed_simd__
#define fma(a, b, c) wasm_f32x4_relaxed_madd(a, b, c)
#else
#define fma(a, b, c) add(mul(a, b), c)
#endif

void *memcpy(void *to, const void *from, unsigned long n) { return __builtin_memcpy(to, from, n); }

static float sqrt1(float x) { return __builtin_sqrtf(x); }
static float sum4(V v) {
  v = add(v, wasm_i32x4_shuffle(v, v, 2, 3, 0, 1));
  return wasm_f32x4_extract_lane(v, 0) + wasm_f32x4_extract_lane(v, 1);
}

/* ---- products of a matrix and rows of numbers ---- */

/*
 * How this processor multiplies whole numbers. The relaxed instruction takes the second factor with or
 * without a sign, whichever is quicker there, so it is asked once.
 */
enum { PLAIN, SIGNED, UNSIGNED };
static int way = PLAIN;

int API(probe)(void) {
#ifdef __wasm_relaxed_simd__
  volatile V w = wasm_i8x16_splat(127), x = wasm_i8x16_splat(-1), none = wasm_i32x4_splat(0);
  int got = wasm_i32x4_extract_lane(wasm_i32x4_relaxed_dot_i8x16_i7x16_add(w, x, none), 0);
  way = got == -4 * 127 ? SIGNED : got == 4 * 127 * 255 ? UNSIGNED : PLAIN; /* or it is cut off on the way */
#endif
  return way;
}

static inline V dot(V w, V x, V sum, int how) {
#ifdef __wasm_relaxed_simd__
  if (how != PLAIN) return wasm_i32x4_relaxed_dot_i8x16_i7x16_add(w, x, sum);
#endif
  /* Weights are never -128, so two products fit. */
  V two = wasm_i16x8_add(wasm_i16x8_extmul_low_i8x16(w, x), wasm_i16x8_extmul_high_i8x16(w, x));
  return wasm_i32x4_add(sum, wasm_i32x4_extadd_pairwise_i16x8(two));
}

/* x = scale * (q - zero) in 256 steps over what there is. Gives the scale; `zero` as `dot` sees it. */
static float squeeze(const float *x, int n, u8 *q, float *zero) {
  V low = all(0), high = low;
  for (int i = 0; i < n; i += 4) low = wasm_f32x4_pmin(low, at(x + i)), high = wasm_f32x4_pmax(high, at(x + i));
  float a = 0, b = 0;
  float l[4], h[4];
  put(l, low), put(h, high);
  FOR(i, 4) a = l[i] < a ? l[i] : a, b = h[i] > b ? h[i] : b;
  float scale = (b - a) / 255.f;
  if (!(scale > 1e-20f)) scale = 1e-20f;
  float nil = __builtin_rintf(-a / scale);
  V by = all(1.f / scale), from = wasm_i32x4_splat((int)nil), flip = wasm_i8x16_splat(way == UNSIGNED ? 0 : -128);
#define four(k) wasm_i32x4_add(wasm_i32x4_trunc_sat_f32x4(wasm_f32x4_nearest(mul(at(x + i + k), by))), from)
  for (int i = 0; i < n; i += 16)
    put(q + i, wasm_v128_xor(flip, wasm_u8x16_narrow_i16x8(wasm_i16x8_narrow_i32x4(four(0), four(4)), wasm_i16x8_narrow_i32x4(four(8), four(12)))));
#undef four
  *zero = way == UNSIGNED ? nil : nil - 128;
  return scale;
}

static inline void eights(V *s, V *lo, V *hi) {
#define add4(a, b, c, d) wasm_i32x4_add(pair(pair1(a, b), pair1(c, d)), pair2(pair1(a, b), pair1(c, d)))
#define pair1(a, b) wasm_i32x4_add(wasm_i32x4_shuffle(a, b, 0, 1, 4, 5), wasm_i32x4_shuffle(a, b, 2, 3, 6, 7))
#define pair(a, b) wasm_i32x4_shuffle(a, b, 0, 2, 4, 6)
#define pair2(a, b) wasm_i32x4_shuffle(a, b, 1, 3, 5, 7)
  *lo = add4(s[0], s[1], s[2], s[3]);
  *hi = add4(s[4], s[5], s[6], s[7]);
}

/*
 * y[t] = W x[t] + bias, for `times` rows of x that begin `hop` numbers after each other. Rows that overlap
 * are the windows of a convolution. After the weights, for every row: its scale, and the sum of its weights.
 */
static inline void eight(const i8 *w, const float *bias, int rows, int cols, const float *x, int times, int hop, float *y, int step, u8 *q, float *scales, float *zeros, int how) {
  int apart = hop >= cols, span = apart ? cols : (times - 1) * hop + cols;
  FOR(t, apart ? times : 1) scales[t] = squeeze(x + t * hop, span, q + t * hop, zeros + t);
  const float *scale = (const float *)(w + rows * cols), *sums = scale + rows;
  for (int r = 0; r < rows; r += 8, w += 8 * cols) FOR(t, times) {
      const u8 *in = q + t * hop;
      const i8 *v = w;
      V s[8];
      FOR(k, 8) s[k] = wasm_i32x4_splat(0);
      for (int c = 0; c < cols; c += 16, v += 128) {
        V now = at(in + c);
#pragma clang loop unroll(full)
        FOR(k, 8) s[k] = dot(at(v + 16 * k), now, s[k], how);
      }
      V lo, hi;
      eights(s, &lo, &hi);
      V zero = all(-zeros[apart ? t : 0]), unit = all(scales[apart ? t : 0]);
      float *out = y + t * step + r;
#define end(k, v) put(out + k, add(mul(mul(fma(zero, at(sums + r + k), wasm_f32x4_convert_i32x4(v)), unit), at(scale + r + k)), bias ? at(bias + r + k) : all(0)))
      end(0, lo);
      end(4, hi);
    }
}

void API(product8)(const i8 *w, const float *bias, int rows, int cols, const float *x, int times, int hop, float *y, int step, u8 *q, float *scales) {
  float *zeros = scales + times;
  if (way == PLAIN) eight(w, bias, rows, cols, x, times, hop, y, step, q, scales, zeros, PLAIN);
  else eight(w, bias, rows, cols, x, times, hop, y, step, q, scales, zeros, SIGNED);
}

/*
 * The same with weights of four bits, two in a byte: of every 32 the first sixteen are in the low halves. Every
 * BLOCK weights have a scale of their own; before the weights of a group come those, then what the zero is worth.
 */
#define BLOCK 64
static inline void four(const u8 *w, const float *bias, int rows, int cols, const float *x, int times, int hop, float *y, int step, u8 *q, float *scales, float *zeros, int how) {
  FOR(t, times) scales[t] = squeeze(x + t * hop, cols, q + t * hop, zeros + t);
  const V half = wasm_i8x16_splat(15), eightless = wasm_i8x16_splat(-8);
  int size = 32 + cols / BLOCK * (32 + 4 * BLOCK);
  for (int r = 0; r < rows; r += 8, w += size) FOR(t, times) {
      const u8 *in = q + t * hop, *v = w + 32;
      V lo = mul(all(-zeros[t]), at(w)), hi = mul(all(-zeros[t]), at(w + 16));
      for (int c = 0; c < cols; c += BLOCK) {
        V s[8];
        FOR(k, 8) s[k] = wasm_i32x4_splat(0);
        const float *scale = (const float *)v;
        v += 32;
        for (int d = 0; d < BLOCK; d += 32, v += 128) {
          V one = at(in + c + d), two = at(in + c + d + 16);
#pragma clang loop unroll(full)
          FOR(k, 8) {
            V both = at(v + 16 * k);
            s[k] = dot(wasm_i8x16_add(wasm_v128_and(both, half), eightless), one, s[k], how);
            s[k] = dot(wasm_i8x16_add(wasm_u8x16_shr(both, 4), eightless), two, s[k], how);
          }
        }
        V a, b;
        eights(s, &a, &b);
        lo = fma(wasm_f32x4_convert_i32x4(a), at(scale), lo);
        hi = fma(wasm_f32x4_convert_i32x4(b), at(scale + 4), hi);
      }
      float *out = y + t * step + r;
      put(out, add(mul(lo, all(scales[t])), bias ? at(bias + r) : all(0)));
      put(out + 4, add(mul(hi, all(scales[t])), bias ? at(bias + r + 4) : all(0)));
    }
}

void API(product4)(const u8 *w, const float *bias, int rows, int cols, const float *x, int times, int hop, float *y, int step, u8 *q, float *scales) {
  float *zeros = scales + times;
  if (way == PLAIN) four(w, bias, rows, cols, x, times, hop, y, step, q, scales, zeros, PLAIN);
  else four(w, bias, rows, cols, x, times, hop, y, step, q, scales, zeros, SIGNED);
}

/* The same with ordinary numbers, for what should stay exact. */
void API(product32)(const float *w, const float *bias, int rows, int cols, const float *x, int times, int hop, float *y, int step) {
  for (int r = 0; r < rows; r += 8, w += 8 * cols) FOR(t, times) {
      const float *in = x + t * hop, *v = w;
      V s[8];
      FOR(k, 8) s[k] = all(0);
      for (int c = 0; c < cols; c += 4, v += 32) {
        V now = at(in + c);
#pragma clang loop unroll(full)
        FOR(k, 8) s[k] = fma(at(v + 4 * k), now, s[k]);
      }
      FOR(k, 8) y[t * step + r + k] = sum4(s[k]) + (bias ? bias[r + k] : 0);
    }
}

/* ---- curves ---- */

static inline V exp4(V x) {
  x = wasm_f32x4_pmin(wasm_f32x4_pmax(x, all(-87.3f)), all(88.f));
  V n = wasm_f32x4_nearest(mul(x, all(1.44269504f)));
  x = fma(n, all(-0.693359375f), x);
  x = fma(n, all(2.12194440e-4f), x);
  V p = all(1.9875691500e-4f);
  p = fma(p, x, all(1.3981999507e-3f));
  p = fma(p, x, all(8.3334519073e-3f));
  p = fma(p, x, all(4.1665795894e-2f));
  p = fma(p, x, all(1.6666665459e-1f));
  p = fma(p, x, all(5.0000001201e-1f));
  p = fma(p, mul(x, x), add(x, all(1)));
  return mul(p, wasm_i32x4_shl(wasm_i32x4_add(wasm_i32x4_trunc_sat_f32x4(n), wasm_i32x4_splat(127)), 23));
}

/* x * Phi(x), with Abramowitz and Stegun 7.1.26 for the error function. */
void API(gelu)(float *x, int n) {
  for (int i = 0; i < n; i += 4) {
    V v = at(x + i), z = wasm_f32x4_abs(mul(v, all(0.70710678f)));
    V t = wasm_f32x4_div(all(1), fma(z, all(0.3275911f), all(1)));
    V p = all(1.061405429f);
    p = fma(p, t, all(-1.453152027f));
    p = fma(p, t, all(1.421413741f));
    p = fma(p, t, all(-0.284496736f));
    p = fma(p, t, all(0.254829592f));
    V rest = mul(mul(mul(p, t), exp4(wasm_f32x4_neg(mul(z, z)))), all(0.5f)); /* what is beyond |x| */
    V below = wasm_f32x4_lt(v, all(0));
    put(x + i, mul(v, wasm_v128_bitselect(rest, sub(all(1), rest), below)));
  }
}

void API(silu)(const float *x, float *y, int n) {
  for (int i = 0; i < n; i += 4) put(y + i, wasm_f32x4_div(at(x + i), add(all(1), exp4(wasm_f32x4_neg(at(x + i))))));
}

void API(elu)(const float *x, float *y, int n) {
  for (int i = 0; i < n; i += 4) {
    V v = at(x + i);
    put(y + i, wasm_v128_bitselect(sub(exp4(v), all(1)), v, wasm_f32x4_lt(v, all(0))));
  }
}

/* ---- the rest of a layer ---- */

/* y = (x - mean) / deviation * gain + shift, for each of `times` rows of n. */
void API(norm)(const float *x, float *y, int times, int n, const float *gain, const float *shift, float eps) {
  FOR(t, times) {
    const float *in = x + t * n;
    float *out = y + t * n;
    V s = all(0), v = all(0);
    for (int i = 0; i < n; i += 4) s = add(s, at(in + i));
    float mean = sum4(s) / n;
    V m = all(mean);
    for (int i = 0; i < n; i += 4) {
      V d = sub(at(in + i), m);
      v = fma(d, d, v);
    }
    V by = all(1 / sqrt1(sum4(v) / n + eps));
    for (int i = 0; i < n; i += 4) {
      V d = mul(sub(at(in + i), m), by);
      put(out + i, gain ? fma(d, at(gain + i), at(shift + i)) : d);
    }
  }
}

/* x += y * gain */
void API(join)(float *x, const float *y, int times, int n, const float *gain) {
  FOR(t, times) for (int i = 0; i < n; i += 4) {
    float *p = x + t * n + i;
    put(p, gain ? fma(at(y + t * n + i), at(gain + i), at(p)) : add(at(p), at(y + t * n + i)));
  }
}

/* x = x * (1 + gain) + shift */
void API(modulate)(float *x, int n, const float *shift, const float *gain) {
  for (int i = 0; i < n; i += 4) put(x + i, fma(at(x + i), add(all(1), at(gain + i)), at(shift + i)));
}

/* Turns every pair in x by the angle of its place: `turn` has a cosine and a sine for each pair of a head. */
void API(turn)(float *x, int heads, int size, const float *turn) {
  FOR(h, heads) for (int i = 0; i < size; i += 4, x += 4) {
    V v = at(x), a = at(turn + i);
    V cos = wasm_i32x4_shuffle(a, a, 0, 0, 2, 2), sin = wasm_i32x4_shuffle(a, a, 1, 1, 3, 3);
    V other = wasm_i32x4_shuffle(v, v, 1, 0, 3, 2);
    static const float sign[4] = {-1, 1, -1, 1};
    put(x, add(mul(v, cos), mul(mul(other, sin), at(sign))));
  }
}

/*
 * What one place takes from the `n` places before it and itself, for every head. Keys and values lie by head,
 * `room` places apart from the next one.
 */
void API(attend)(const float *q, const float *keys, const float *values, int heads, int size, int room, int n, float *y, float *w) {
  float by = 1 / sqrt1(size);
  FOR(h, heads) {
    const float *k = keys + h * room * size, *v = values + h * room * size;
    float most = -1e30f;
    FOR(p, n) {
      V a = all(0), b = all(0);
      for (int i = 0; i < size; i += 8) a = fma(at(q + i), at(k + i), a), b = fma(at(q + i + 4), at(k + i + 4), b);
      w[p] = sum4(add(a, b)) * by;
      most = w[p] > most ? w[p] : most;
      k += size;
    }
    V top = all(most), sum = all(0);
    for (int p = n; p % 4; p++) w[p] = -1e30f;
    for (int p = 0; p < n; p += 4) {
      V e = exp4(sub(at(w + p), top));
      if (p + 4 > n) FOR(j, 4) if (p + j >= n) ((float *)&e)[j] = 0;
      put(w + p, e);
      sum = add(sum, e);
    }
    float whole = 1 / sum4(sum);
    for (int i = 0; i < size; i += 4) put(y + i, all(0));
    FOR(p, n) {
      V part = all(w[p] * whole);
      for (int i = 0; i < size; i += 4) put(y + i, fma(part, at(v + i), at(y + i)));
      v += size;
    }
    q += size;
    y += size;
  }
}
