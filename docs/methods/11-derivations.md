# 11. Derivations and worked examples

The other chapters state the formulas. This one shows where they come from, with numbers that can be redone by hand.

## 11.1 From pixels to µm, and what an error costs
With a bar of $`L`$ px for $`\ell`$ µm, $`p = L/\ell`$ and a distance of $`d`$ px is $`t = d/p = d\,\ell/L`$.

**Scale.** Differentiating, $`\dfrac{\delta t}{t} = -\dfrac{\delta p}{p} = -\dfrac{\delta L}{L}`$: a relative error on the bar becomes the same relative error on every thickness, and twice that on every area. Example: the reflow bar is $`30.4 \times 7.5 = 228`$ px long, so one pixel is 0.44 %. The choice between the outer length and the cap centres is worth about 5 % (§1.1): it is the larger error by far.

**Tilt in the picture.** Thickness is read along a column. If the layers are inclined by $`\theta`$, the column crosses them obliquely and
```math
t_{read} = \frac{t}{\cos\theta}\qquad (1.5° : +0.03\ \%,\quad 5° : +0.4\ \%).
```

**Tilt of the section itself.** If the cutting plane is inclined by $`\varphi`$ from the normal to the layers, the same formula holds, but nothing in the picture shows it: 10° gives +1.5 %, 20° gives +6.4 %. The app cannot correct it.

**Whole pixels.** Lines sit on whole rows. A rounding error is uniform over one pixel, with variance $`1/12`$. A thickness is the difference of two lines, so
```math
\sigma_{round} = \frac1p\sqrt{\frac{1}{12} + \frac{1}{12}} = \frac{0.41}{p},
```
i.e. 0.013 µm per column at 30.4 px/µm. It is negligible next to the choice of the edge.

## 11.2 Otsu's threshold
Split the values into two classes at $`t`$, with shares $`w_0, w_1`$ and means $`\mu_0, \mu_1`$. The total variance does not depend on $`t`$ and splits into two parts:
```math
\sigma^2 = \underbrace{w_0\sigma_0^2 + w_1\sigma_1^2}_{\text{within the classes}} + \underbrace{w_0(\mu_0 - \mu)^2 + w_1(\mu_1-\mu)^2}_{\text{between the classes}},\qquad \mu = w_0\mu_0 + w_1\mu_1 .
```
Replacing $`\mu`$, $`\mu_0 - \mu = w_1(\mu_0 - \mu_1)`$ and $`\mu_1 - \mu = -w_0(\mu_0 - \mu_1)`$, so the second part is
```math
w_0 w_1^2(\mu_0-\mu_1)^2 + w_1 w_0^2 (\mu_0-\mu_1)^2 = w_0 w_1 (\mu_0 - \mu_1)^2 .
```
Making the classes as uniform as possible is therefore the same as making this product as large as possible (§2.2). For three classes, $`\sum_j w_j(\mu_j - \mu)^2 = \sum_j S_j^2/w_j - \mu^2`$ with $`S_j = w_j\mu_j`$, and $`\mu^2`$ is a constant, hence the criterion of `otsu3`.

*When it fails.* Otsu always returns a threshold, even when the values form a single group. It also moves toward the larger group when the two sizes are very different.

## 11.3 The boundary line as the most likely line
Suppose the picture gives each position $`y`$ in column $`x`$ a likelihood $`\propto e^{-C(x,y)}`$, and that the step between neighbouring columns has a probability $`\propto e^{-\Phi(\Delta y)}`$. The probability of a whole line is the product
```math
P(y_0,\dots,y_{W-1}) \propto \prod_x e^{-C(x,y_x)}\ \prod_{x\ge1} e^{-\Phi(y_x - y_{x-1})},
```
and its largest value is reached where $`\sum C + \sum\Phi`$ is smallest: the path of §3. The penalty is then a statement about the interface:
- $`\Phi = s\,\Delta^2`$ is a Gaussian law for the steps, with $`\sigma = 1/\sqrt{2s}`$ px. Large steps are very unlikely: *Smooth*.
- $`\Phi = \lambda|\Delta|`$ is a Laplace law. Rare large steps stay possible: *Rough*, for scalloped IMC.

Here $`s`$ and $`\lambda`$ are the factors of the formulas, not the *Smooth* value of the stack editor. In a stack, with *Smooth* $`= S`$, the penalty is $`\Phi = 0.3\,S\,(15/p)^2\,\Delta t^2`$ on the change of thickness, with steps of at most $`\max(2, p/10)`$ px (§3.2). For $`S = 1`$ at 30.4 px/µm, $`\sigma \approx 2.6`$ px and the steps stop at 3 px.

This is an interpretation: the costs are tuned, they are not measured probabilities.

**Why the recursion gives the exact minimum.** Let $`A(x,y)`$ be the lowest cost of a line that ends at $`(x,y)`$. Its previous point is some $`(x-1,y')`$, and the part before it must itself be the cheapest line ending there; if not, replacing it would lower the total. So
```math
A(x,y) = C(x,y) + \min_{y'}\,[A(x-1,y') + \Phi(y-y')] .
```
There are $`H^W`$ possible lines; the recursion needs $`W \times H \times (\text{steps allowed})`$ operations.

**Example.** Four columns, four rows, $`\Phi = 2\Delta^2`$. Costs $`C`$ (low = edge):

| Row | $`x=0`$ | $`x=1`$ | $`x=2`$ | $`x=3`$ |
|---|---|---|---|---|
| 0 | −1 | 0 | −2 | 0 |
| 1 | **−6** | **−5** | **−1** | **−6** |
| 2 | −2 | −3 | −1 | −2 |
| 3 | 0 | −1 | −7 | −1 |

Accumulated costs $`A`$, with the best previous row in brackets:

| Row | $`x=0`$ | $`x=1`$ | $`x=2`$ | $`x=3`$ |
|---|---|---|---|---|
| 0 | −1 | −4 (1) | −11 (1) | −11 (0) |
| 1 | −6 | −11 (1) | −12 (1) | **−18** (1) |
| 2 | −2 | −7 (1) | −10 (1) | −12 (1) |
| 3 | 0 | −1 (2) | −12 (2) | −13 (3) |

One cell in full: $`A(3,1) = -6 + \min(-11 + 2,\ -12 + 0,\ -10 + 2,\ -12 + 8) = -6 - 12 = -18`$. The lowest final value is −18, and going back through the brackets gives the rows 1, 1, 1, 1. In column 2 the strongest edge is row 3 (−7), perhaps a pore. Taking it would give $`-6-5-7-6 = -24`$ for the picture but $`2 \times 4 + 2 \times 4 = 16`$ for the two jumps, −8 in all: the line ignores it.

## 11.4 The *Rough* minimum in two passes
$`m(t) = \min_{t'} [A(t') + \lambda|t-t'|]`$ looks like $`T^2`$ operations. Split it at $`t`$:
```math
F(t) = \min_{t'\le t}[A(t') - \lambda t'] + \lambda t,\qquad B(t) = \min_{t'\ge t}[A(t') + \lambda t'] - \lambda t,\qquad m = \min(F,B).
```
For $`t' \le t`$, $`|t-t'| = t - t'`$, which is the first form; for $`t' \ge t`$ it is the second. Each minimum is a running minimum, updated in one operation when $`t`$ moves by one, so the cost is $`2T`$ and the result is exact.

## 11.5 Distance transform
In one row, $`D(x) = \min_{q}[(x-q)^2 + f(q)]`$ is the lower envelope of parabolas of the same shape, one per pixel $`q`$. Two of them, at $`q \lt r`$, cross once, at
```math
s = \frac{(f(r) + r^2) - (f(q) + q^2)}{2(r-q)} .
```
Left of $`s`$ the parabola of $`q`$ is lower, right of it that of $`r`$. Keeping only the parabolas that appear in the envelope takes one pass. Since $`(x-x')^2 + (y-y')^2`$ is a sum, doing the columns and then the rows gives the exact Euclidean distance in two dimensions.

## 11.6 Boundary between two grey levels
Two layers have medians $`m_a \lt m_b`$ and spreads $`s_a, s_b`$ (MAD). The fair boundary is the same number of spreads from both:
```math
\frac{\tau - m_a}{s_a} = \frac{m_b - \tau}{s_b}\quad\Rightarrow\quad \tau = \frac{m_a s_b + m_b s_a}{s_a + s_b}.
```
With equal spreads it is the middle. A layer with a large spread pushes the boundary away from itself. Example: 80 ± 4 and 100 ± 12 give $`\tau = (80\times12 + 100\times4)/16 = 85`$, which is 1.25 spreads from each.

**Region cost.** If a pixel is on the wrong side of $`\tau`$ with the same probability everywhere, the most likely line is the one with the fewest wrong pixels. That is why the region cues (§5.3) count misclassified pixels on both sides. The count is divided by $`p`$ to be in µm, so the cost of one column does not depend on the magnification. The balance with the smoothness still does: a finer picture has more columns per µm, and for the same shape the smoothness weighs less against the picture, as $`1/p^2`$ for *Smooth* and $`1/p`$ for *Rough*.

## 11.7 Thickness with a line that turns back
In a column, each line crosses at one or more heights. Going down, every crossing of line $`k`$ changes the parity of its count; an odd count means "below line $`k`$". The layer index is the number of lines with an odd count.

Example with the solder/IMC line crossing at 10, 14 and 17 px, and the IMC/Ni line at 30 px, $`p = 10`$ px/µm:

| Rows | Odd counts | Layer |
|---|---|---|
| 0–10 | none | solder |
| 10–14 | line 1 | IMC |
| 14–17 | none | solder (pocket) |
| 17–30 | line 1 | IMC |
| from 30 | lines 1 and 2 | Ni |

IMC thickness $`= (4 + 13)/10 = 1.7`$ µm. Measured from the top crossing without the pocket it would be 2.0 µm, and from the lowest crossing 1.3 µm.

## 11.8 Interval of the mean when columns are alike
Neighbouring columns are not independent. For $`n`$ values of variance $`\sigma^2`$ and autocorrelation $`\rho_k`$,
```math
\mathrm{Var}(\bar t) = \frac{1}{n^2}\sum_{i,j}\mathrm{Cov}(t_i,t_j) = \frac{\sigma^2}{n}\left[1 + 2\sum_{k=1}^{n-1}\left(1 - \frac kn\right)\rho_k\right] \approx \frac{\sigma^2}{n}\,\tau .
```
It is the variance of a mean of $`n_{eff} = n/\tau`$ independent values. The app sums the measured $`\rho_k`$ up to the first one that is not positive, because beyond it they are mostly noise.

Published samples, IMC with the grain contour, 2560 columns (84.2 µm) at 30.4 px/µm:

| Picture | Mean (µm) | SD (µm) | $`\tau`$ (columns) | $`n_{eff}`$ | 95 % interval (µm) |
|---|---|---|---|---|---|
| reflow_01 | 2.33 | 1.05 | 60 | 42 | ±0.33 |
| reflow_02 | 2.63 | 1.09 | 220 | 12 | ±0.71 |
| reflow_03 | 2.55 | 0.97 | 74 | 35 | ±0.34 |
| reflow_04 | 2.62 | 1.07 | 100 | 26 | ±0.44 |
| reflow_07 | 3.29 | 1.10 | 53 | 48 | ±0.32 |
| reflow_10 | 3.59 | 1.26 | 90 | 28 | ±0.48 |

Reflow 10 in full: $`n_{eff} = 2560/90.07 = 28.4`$, $`\nu = 27.4`$, $`t = 1.96 + 2.37/27.4 + 2.8/27.4^2 = 2.050`$, half-width $`= 2.050 \times 1.259/\sqrt{28.4} = 0.48`$ µm. Treating the 2560 columns as independent would give ±0.05 µm, ten times too narrow.

The intervals of reflows 1 to 4 overlap widely: these four pictures do not show a growth. The interval covers one field of view only (§7.2), and neither the scale error (§11.1) nor the choice of the edge is in it.

**The 95 % is nominal.** The $`\rho_k`$ are estimated from the same profile, which makes the interval slightly too narrow. In a simulation of 3000 correlated profiles of 2560 columns, it held the true mean 93 % of the time for $`\tau = 60`$, 92 % for $`\tau = 100`$ and 90 % for $`\tau = 220`$ (the case of reflow 2).

**The formula for $`t`$.** $`1.96 + 2.37/\nu + 2.8/\nu^2`$ replaces a table of Student's law. It gives 2.177 for $`\nu = 12`$ (exact 2.179) and 2.728 for $`\nu = 4`$ (exact 2.776).

## 11.9 Areas of a crimp
An area is a count of pixels times the area of one pixel, $`A = N_{px}\,(f/p)^2`$. The void rate is a ratio of two counts in the same picture, so the scale cancels:
```math
\frac{|\mathcal V|\,(f/p)^2}{|\mathcal C|\,(f/p)^2} = \frac{|\mathcal V|}{|\mathcal C|} .
```
This is why the void rate and the number of strands do not depend on the scale bar, while the strand areas change with its square: a scale 2 % too high gives areas about 4 % too small.
