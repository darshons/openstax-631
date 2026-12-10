/* Critical Lens adaptive engine — one-parameter IRT model, normal-ogive (probit) form.
 *
 * Source of truth for the engine that is inlined into every bank page between the
 * markers below (run `python3 tools/sync_engine.py` after editing this file).
 * Model and estimation follow devanshan/raschmodelgradientdescent (Team Critical Lens):
 *
 *   P(student answers item j correctly) = Phi(theta - b_j)
 *
 *   theta  = the student's ability, b_j = the item's difficulty, Phi = standard normal CDF.
 *   theta is the MAP estimate under a N(0,1) prior from the student's graded answers so far.
 *   b_j comes from tools/calibrate.py (IRT_B in the page) or, before any class data exists,
 *   from the item's 1–5 difficulty level (rubric in generator/GENERATE.md): b = (level - 3) * 0.75,
 *   i.e. 1 -> -1.5, 2 -> -0.75, 3 -> 0, 4 -> +0.75, 5 -> +1.5.
 *
 * Selection: like the teammate's sampler, compute the model's predicted success for every
 * unanswered item and sample the next item from a multinomial, rather than always taking the
 * single best match. Weights centre on items the student should get right about 70 % of the
 * time (b ≈ theta - 0.52), so as theta rises after correct answers the items get harder.
 */
/*<adaptive-engine>*/
const CLA = (function () {
  const SQRT2 = Math.SQRT2;
  // erfc with relative error < 1.2e-7 (Numerical Recipes erfcc)
  function erfc(x) {
    const z = Math.abs(x), t = 1 / (1 + 0.5 * z);
    const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
      t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 +
      t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? r : 2 - r;
  }
  const Phi = z => 0.5 * erfc(-z / SQRT2);                 // standard normal CDF
  const phi = z => Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
  // inverse mills ratio phi(z)/Phi(z), stable for very negative z
  const mills = z => (z < -8 ? -z + 1 / -z : phi(z) / Math.max(Phi(z), 1e-300));
  // inverse normal CDF (Acklam), for converting a target success rate to an offset
  function PhiInv(p) {
    const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239],
      b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572],
      c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
      d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
    const lo = 0.02425, tail = q => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
    if (p < lo) return tail(Math.sqrt(-2 * Math.log(p)));
    if (p > 1 - lo) return -tail(Math.sqrt(-2 * Math.log(1 - p)));
    const q = p - 0.5, r = q * q;
    return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  }
  const LEVEL_STEP = 0.75;                                  // b distance between adjacent levels
  const priorB = level => (level >= 1 && level <= 5 ? (level - 3) * LEVEL_STEP : 0);

  /* MAP ability estimate: maximise  sum_k log Phi(s_k (theta - b_k)) - theta^2 / (2 sd^2)
     (the teammate's loss for a single student), by Newton's method.
     responses: [{b, y}] with y = 1 (correct) or 0. Returns {theta, se, n}. */
  function estimateTheta(responses, priorSd) {
    const v = (priorSd || 1) ** 2;
    let theta = 0, H = -1 / v;
    for (let it = 0; it < 30; it++) {
      let g = -theta / v; H = -1 / v;
      for (const r of responses) {
        const s = r.y ? 1 : -1, z = s * (theta - r.b), l = mills(z);
        g += s * l;
        H -= l * (z + l);
      }
      const step = g / H;
      theta -= Math.max(-2, Math.min(2, step));
      if (Math.abs(step) < 1e-6) break;
    }
    return { theta, se: 1 / Math.sqrt(-H), n: responses.length };
  }

  /* Sample the next item. candidates: [{id, b}]. Returns {id, b, p, weights}.
     opts.target: desired success probability (default 0.7); opts.spread: width of the
     difficulty window in ability units (default 0.6); opts.rng: () => [0,1). */
  function pickNext(candidates, theta, opts) {
    if (!candidates.length) return null;
    const o = Object.assign({ target: 0.7, spread: 0.6, rng: Math.random }, opts || {});
    const aim = theta - PhiInv(o.target);
    const w = candidates.map(c => Math.exp(-((c.b - aim) ** 2) / (2 * o.spread ** 2)) + 1e-9);
    const total = w.reduce((x, y) => x + y, 0);
    let u = o.rng() * total, k = 0;
    while (k < w.length - 1 && (u -= w[k]) > 0) k++;
    const c = candidates[k];
    return { id: c.id, b: c.b, p: Phi(theta - c.b), aim, weights: w.map(x => x / total) };
  }

  return { Phi, phi, PhiInv, priorB, estimateTheta, pickNext };
})();
if (typeof globalThis !== 'undefined') globalThis.CLAdaptive = CLA;
/*</adaptive-engine>*/
