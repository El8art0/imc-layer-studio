# 10. Series report: curves, fits and charts — `fitAll`, `buildReport` (app.js)

**Compile** compares one layer over several pictures, each with a value $`x_i`$ (number of reflows, hours, cycles). The value plotted is the mean thickness $`\bar t_i`$ of the picture (§7.2). A picture where the layer has no value is left out and named in the report.

## 10.1 Least squares
A straight line $`y = a + b\,u`$ is fitted to the $`N`$ points $`(u_i, y_i)`$ by minimising $`S(a,b) = \sum_i (y_i - a - b\,u_i)^2`$. Setting both derivatives to zero,
```math
\frac{\partial S}{\partial a} = -2\sum_i (y_i - a - b u_i) = 0,\qquad \frac{\partial S}{\partial b} = -2\sum_i u_i (y_i - a - b u_i) = 0,
```
gives
```math
b = \frac{\sum_i (u_i - \bar u)(y_i - \bar y)}{\sum_i (u_i - \bar u)^2},\qquad a = \bar y - b\,\bar u .
```
All the pictures have the same weight, whatever their SD or their share of weak edges.

## 10.2 The three laws
| Name in the report | Law | Fitted as | Needs |
|---|---|---|---|
| Linear | $`t = a + b\,x`$ | $`u = x`$ | |
| Square root (diffusion) | $`t = a + b\sqrt x`$ | $`u = \sqrt x`$ | $`x \ge 0`$ |
| Power law | $`t = A\,x^n`$ | $`\ln t = \ln A + n \ln x`$ | $`x \gt  0`$, $`t \gt  0`$ |

**Why a square root.** If the layer grows because atoms diffuse through it, the flux is inversely proportional to its thickness, and with $`\tau`$ the time at temperature
```math
\frac{dt}{d\tau} = \frac{k}{t}\quad\Rightarrow\quad t\,dt = k\,d\tau\quad\Rightarrow\quad t^2 = t_0^2 + 2k\tau .
```
For $`t_0 = 0`$, $`t = \sqrt{2k\tau}`$: the exponent is 1/2. If the reaction at the interface sets the pace instead, $`dt/d\tau`$ is constant and the exponent is 1. In liquid solder, scallops that grow by ripening, the large ones at the expense of the small ones, follow an exponent of 1/3 (Kim and Tu, *Phys. Rev. B* 53, 16027, 1996, [doi:10.1103/PhysRevB.53.16027](https://doi.org/10.1103/PhysRevB.53.16027)).

- The app fits $`t = a + b\sqrt x`$, not $`t^2 = t_0^2 + 2kx`$. The two are the same only when the first layer is negligible, so $`a`$ is a fitted offset and not the thickness of the first layer.
- Using the number of reflows as $`x`$ assumes that each reflow adds the same time at the same temperature.

**What the power law minimises.** The fit is made on logarithms. Since $`\ln t - \ln \hat t \approx (t - \hat t)/\hat t`$, it minimises the *relative* errors, whereas the other two minimise errors in µm. Without an offset it also forces $`t = 0`$ at $`x = 0`$.

## 10.3 Coefficient of determination
```math
R^2 = 1 - \frac{\sum_i (y_i - \hat y_i)^2}{\sum_i (y_i - \bar y)^2}
```
is computed in µm for the three laws, the power law included, so the three values are in the same unit. The power law starts with a small handicap: it is fitted on logarithms, so it does not reach the highest $`R^2`$ it could have in µm. The report names the law with the highest $`R^2`$.

*Limit.* The highest $`R^2`$ of three laws with two parameters, on a few points, does not prove a mechanism. $`R^2`$ says how close the points are to the curve, not which law is right.

## 10.4 Worked example: the six reflow samples
Means of the published pictures, grain contour: $`x = 1, 2, 3, 4, 7, 10`$ and $`\bar t = 2.33,\ 2.63,\ 2.55,\ 2.62,\ 3.29,\ 3.59`$ µm.

$`\bar x = 4.5`$, $`\bar y = 2.835`$, $`\sum (x_i-\bar x)^2 = 57.5`$, $`\sum (x_i-\bar x)(y_i - \bar y) = 8.105`$, so $`b = 0.1410`$ µm per reflow and $`a = 2.835 - 0.1410 \times 4.5 = 2.201`$ µm.

| Law | Result | $`R^2`$ | 95 % interval of the slope or exponent |
|---|---|---|---|
| Linear | $`2.201 + 0.1410\,x`$ | 0.951 | ±0.044 |
| Square root | $`1.663 + 0.588\sqrt x`$ | 0.917 | ±0.245 |
| Power law | $`2.232\,x^{0.184}`$ | 0.865 | ±0.106 |

(The report uses unrounded means and shows 0.1402 and 0.949 for the linear law.) The intervals are not in the report. They come from
```math
b \pm t_{0.975,\,N-2}\ \sqrt{\frac{\sum_i (y_i - \hat y_i)^2 / (N-2)}{\sum_i (u_i - \bar u)^2}},\qquad t_{0.975,\,4} = 2.776 .
```
With an offset allowed, the linear and square-root laws are close to each other, and six points with one field of view each do not choose between them. The pure power law has no offset: its exponent lies between 0.08 and 0.29, which leaves out 1/2 and also 1/3. This does not rule out diffusion or ripening, because a pure power law ignores the layer already there after the first reflow.

## 10.5 Charts
- **Trend**: mean ± 1 SD, median, and a band from P10 to P90. The bars show how uneven the layer is, not the uncertainty of the mean.
- **Box plot**: box from P25 to P75, median, whiskers from **P5 to P95**, mean as a diamond. The box plot window of the app uses the fences of §7.3 instead.
- **Profiles**: thickness of every column along the picture.
- **Hollow points** mark means where the weak edge (§6) covers half of the width or more. A smaller share is given in the tables only.
- `series.csv` holds every layer of every slice, without exclusions.
