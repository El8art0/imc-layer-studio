# 7. Contours, thickness, statistics, views

## 7.1 Contour lines that turn back — `applyContours`, `autoContour`, `contourLabels`
A line stored as one row per column cannot follow an undercut or a column of IMC rising into the solder. Since 0.6.0 a line can be replaced, partly or fully, by a **polyline** $`\mathcal P_k`$.

- **Hand contour**: the stroke (snapped by §3.4 if guided) replaces the part of the current polyline between the vertices nearest to its two ends.
- **Automatic contour** (stacks, `autoContour`): grey statistics just above ($`\mu_A, \sigma_A`$, 0.6–1.2 µm) and below ($`\mu_B, \sigma_B`$) the line. If $`|\mu_A - \mu_B| \lt  1.5\min(\sigma_A, \sigma_B)`$ nothing is done. Otherwise a pixel above the line, within the layer's maximum thickness (≤ 15 µm), is a candidate when it looks like the lower layer:
  ```math
  |g - \mu_B| \lt  2.5\sigma_B \quad\text{and}\quad \frac{|g-\mu_B|}{\sigma_B} \lt  \frac{|g - \mu_A|}{\sigma_A}.
  ```
  Candidates are opened with a square of side $`2r_o + 1`$, $`r_o \approx 0.2`$ µm (removes specks and thin necks), the part connected to the lower layer is kept, and its upper outline is traced (Moore neighbour tracing, 5-point smoothing).
- **Thickness with contours.** In each column $`x`$, all crossings of all polylines are sorted by $`y`$. Each crossing toggles the parity of its polyline; the layer index at a given $`y`$ is the number of polylines crossed an odd number of times. The thickness of layer $`i`$ in that column is the **total vertical length** where the index is $`i`$:
  ```math
  t_i(x) = \frac1P \sum_{\text{segments } [y_a, y_b) \text{ with index } i} (y_b - y_a).
  ```
  A pocket of solder trapped under an IMC column therefore counts as solder, and the IMC is counted where it really is. Without contours this reduces to $`t_i = (y_i - y_{i-1})/P`$.

## 7.2 Statistics per layer — `stats` (core.js), `quart`, `outlierRows` (app.js)
For the $`n`$ thickness values of a layer (one per column, or every 0.2 µm on the built-in detector):
- mean $`\bar t`$, SD $`= \sqrt{\frac1n\sum (t - \bar t)^2}`$ (population SD, $`1/n`$),
- median $`s_{\lfloor n/2\rfloor}`$, P10 $`= s_{\lfloor 0.1 n \rfloor}`$, P90 $`= s_{\min(n-1, \lfloor 0.9 n\rfloor)}`$, min, max.

Neighbouring columns are strongly correlated (lines are smoothed), so $`n`$ is **not** the number of independent measurements.

**Interval of the mean** (`meanCI`). With $`\rho_k`$ the autocorrelation of the profile at lag $`k`$, the integrated autocorrelation time is summed up to the first negative value ($`k \le n/3`$):
```math
\tau = 1 + 2\sum_{k=1}^{K}\rho_k,\qquad n_{eff} = \frac{n}{\tau},\qquad \bar t \pm t_{0.975,\,n_{eff}-1}\,\frac{s}{\sqrt{n_{eff}}},
```
with $`s`$ the SD ($`1/(n-1)`$) and $`t \approx 1.96 + 2.37/\nu + 2.8/\nu^2`$ ($`\nu = n_{eff} - 1`$). On the reflow profiles $`n_{eff}`$ is 12 to 48 (§11.8). The interval covers **one field of view**: the scatter between fields, specimens or sections is not in it and needs several pictures per condition.

**Thin layers**: a layer whose median is below 0.8 µm is tagged "thin" (near the resolution of optical microscopy, ASTM B487); its value is indicative. For the layer under a grain-contour line the limit is 1.2 µm: at 1.2 µm the error found was -0.07 to +0.18 µm (two separate checks, 200 and 360 sections). These figures come from synthetic pictures only; no hand trace of a thin IMC exists yet. Where no contour is found the layer shows no value (statistics skip those columns).

## 7.3 Outliers (box-plot rule)
Quartiles with linear interpolation, $`Q(q) = s_l + (s_h - s_l)(i - l)`$ with $`i = q(n-1)`$. Fences
```math
L = Q_1 - 1.5\,\mathrm{IQR},\qquad U = Q_3 + 1.5\,\mathrm{IQR},\qquad \mathrm{IQR} = Q_3 - Q_1 .
```
Values outside are flagged (red on the picture, listed in the summary with their share). They are **never removed silently**: "exclude outliers" is a choice of the user, saved with the image, and the report says so.

## 7.4 Crimp areas
See [08-crimp.md](08-crimp.md): areas are pixel counts × $`(f/p)^2`$ µm²; strand SD uses $`1/(n-1)`$.

## 7.5 Views (no effect on measurements)
- **False colour** (`falseColour`, `traceColour`, `greyWindow`): the flat-field grey is mapped through the Turbo colour map (polynomial approximation of Google's Turbo) inside a window $`[l, h]`$; below and above the window are shown in grey. The window of a layer pair is learned like §6.3 (`traceWindow`): $`[\min(m_a, m_b) - 1.5\,s, \max(m_a,m_b) + 1.5\,s]`$ with medians and MADs of the two layers. Optional 8 bands.
- **Phase map**: each pixel gets the colour of its layer; in the alloy, void and dark phase by $`t_{void}`$, $`t_{dark}`$.
