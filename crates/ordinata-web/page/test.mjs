// node test.mjs FOLDER : the built page's program against the textbook sums for a weighted line, in exact fractions.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const at = pathToFileURL(process.argv[2] + '/');
const { start } = await import(new URL('engine.js', at));
const fit = await start(await WebAssembly.compile(await readFile(new URL('ordinata.wasm', at))));
const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${what}: ${a} is not ${b}`);

const x = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5], y = [1.31, 2.22, 2.94, 4.13, 4.86, 6.08, 6.79, 8.21, 8.84, 10.25], u = [0.08, 0.08, 0.08, 0.1, 0.1, 0.12, 0.12, 0.15, 0.15, 0.2];
const began = performance.now();
const reply = fit({ title: 'Test', x, y, u, degree: 1, at: Array.from({ length: 49 }, (_, i) => i / 10), report: false });
console.log('49 places and the fit:', Math.round(performance.now() - began), 'ms');

// The closed form, with whole numbers: x in halves, y and u in hundredths, weights times a common multiple.
const X = x.map((v) => BigInt(Math.round(v * 2))), Y = y.map((v) => BigInt(Math.round(v * 100))), U = u.map((v) => BigInt(Math.round(v * 100)));
const L = 1440000n * 100n, w = U.map((v) => { const q = (L * 10n ** 6n) / (v * v); assert.equal(q * v * v, L * 10n ** 6n); return q; });
const sum = (f) => w.reduce((t, k, i) => t + k * f(i), 0n);
const S = sum(() => 1n), Sx = sum((i) => X[i]), Sy = sum((i) => Y[i]), Sxx = sum((i) => X[i] * X[i]), Sxy = sum((i) => X[i] * Y[i]);
const D = S * Sxx - Sx * Sx, ratio = (a, b) => Number((a * 10n ** 30n) / b) / 1e30, scale = Number(L * 10n ** 6n);
near(reply.estimates[0], ratio(Sxx * Sy - Sx * Sxy, D) / 100, 'constant');
near(reply.estimates[1], (ratio(S * Sxy - Sx * Sy, D) / 100) * 2, 'slope');
near(reply.uncertainties[0], Math.sqrt((Number(Sxx) / Number(D)) * scale) / 100, 'uncertainty of the constant');
near(reply.uncertainties[1], (Math.sqrt((Number(S) / Number(D)) * scale) / 100) * 2, 'uncertainty of the slope');
for (const [x0, , u0] of reply.line) {
  const X0 = x0 * 2, v = ((Number(Sxx) - 2 * X0 * Number(Sx) + X0 * X0 * Number(S)) / Number(D)) * scale;
  near(u0, Math.sqrt(v) / 100, `uncertainty of the line at ${x0}`);
}

// A cubic through a cubic comes back, with its terms in order.
const xs = [-3, -2, -1, 0, 1, 2, 3], cubic = fit({ title: 'Test', x: xs, y: xs.map((v) => 5 - 2 * v + 3 * v ** 2 + 7 * v ** 3), u: xs.map(() => 1), degree: 3, at: [2], report: true });
[5, -2, 3, 7].forEach((v, i) => near(cubic.estimates[i], v, `term ${i}`));
near(cubic.line[0][1], 5 - 4 + 12 + 56, 'the curve at 2');
assert.match(cubic.report, /<html/);
assert.throws(() => fit({ title: 'Test', x: [1], y: [1], u: [1], degree: 1, at: [], report: false }));
console.log('ok');
