# 2. Shared toolbox (core.js, `IMC.tools`)

## 2.1 Filters
- **Gaussian blur** `blur(a, σ)`: separable, kernel $`k_i \propto e^{-i^2/2\sigma^2}`$ for $`|i| \le r`$, $`r = \lceil \sigma\sqrt{-2\ln 0.002}\rceil + 1`$ (ImageJ accuracy 0.002), edges extended.
- **Column mean** `colAvg(a, w)`: $`\bar a(x,y) = \frac{1}{|N|}\sum_{x' \in N} a(x', y)`$ with $`N = [x - \lfloor w/2\rfloor, x + \lfloor w/2\rfloor]`$ clipped at the borders. It smooths along the layers, not across them.
- **Box filter** `boxF(a, r)`: square $`(2r+1)^2`$ mean, clipped at the borders.
- **Median filter** `medFilt(v, k)` on a line $`y(x)`$: median of the $`k`$ neighbours (clipped). Used to remove one-column spikes of a line.

## 2.2 Thresholds
- **Otsu** `otsu(v)`: 256 bins between min and max; the threshold maximises the between-class variance
  ```math
  \sigma_B^2(t) = w_0(t)\,w_1(t)\,[\mu_0(t) - \mu_1(t)]^2 .
  ```
  The value returned is the upper edge of the chosen bin. `otsuR(v, lo, hi)` does the same on a fixed range.
- **Two-threshold Otsu** `otsu3(v)`: 128 bins, exhaustive search of $`t_1 \lt  t_2`$ maximising $`\sum_{j=0}^{2} S_j^2 / w_j`$ (equivalent to the between-class variance of three classes).

## 2.3 Euclidean distance transform — `edt2`
Exact squared distance to the nearest pixel of a given value, by the separable lower-envelope method of Felzenszwalb & Huttenlocher (2012):
```math
D(x,y) = \min_{(x',y')} \left[(x-x')^2 + (y-y')^2\right],
```
computed as two 1-D passes (columns, then rows), each $`O(n)`$.

## 2.4 Binary morphology with a disc
With $`D_0`$ the squared distance to the background and $`D_1`$ the squared distance to the object:
- erosion: $`E_r(M) = \{ M = 1 \text{ and } D_0 \gt  r^2 \}`$,
- dilation: $`D_r(M) = \{ M = 1 \text{ or } D_1 \le r^2 \}`$,
- opening $`O_r = D_r \circ E_r`$, closing $`C_r = E_r \circ D_r`$.

This is morphology with a Euclidean disc of radius $`r`$ (real-valued $`r`$ allowed).

## 2.5 Connected components and holes
- `ccLabel`: 4-connected labelling (flood fill), with the size of each component. `largestCC` keeps the biggest.
- `fillHoles`: the background reachable from the picture border (4-connected) stays background; everything else becomes object.

## 2.6 Percentile `pctOf(a, mask, q)` = $`s_{\lfloor q(n-1)\rfloor}`$ of the masked values.
