# Reference cases for Ordinata

All observations here are synthetic. The small cases have answers you can calculate independently, so a test can catch a mistake in the solver even when the program produces the same answer every time.

Start with [exact recovery](exact-recovery/PROVENANCE.md). Its five points lie on `y = 3 + 2x`. A correct fit recovers an intercept of 3 and a slope of 2. With unit standard errors, the expected covariance is the inverse of `AᵀA`, where `A` is the design matrix.

The derivations use the normal equations and Cramer's rule. Ordinata uses singular value decomposition. Each stored case includes a `PROVENANCE.md` file that shows where its expected values come from.

- [Unequal standard errors](weighted-heteroscedastic/PROVENANCE.md) checks how much weight each observation receives.
- [Ridge penalty](ridge-prior-penalty/PROVENANCE.md) checks a nonzero prior and a different penalty for each parameter.
- [Rank deficiency](rank-deficient/PROVENANCE.md) repeats a column. The solver must detect the loss of rank and decline to report uncertainty it cannot justify.

The `ill-conditioned` test generates its own case so the true parameter values stay out of the project supplied to the solver. On that example, regularization chosen by generalized cross-validation recovers the held-out values more closely than an unregularized fit.
