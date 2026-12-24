# 4. Built-in detector of sample 3 — `analyse` (core.js)

Port of IMCCore 1.7 (Fiji panel), validated against the Java code (aged sample 3: Ni 1.88, Ni-side IMC 0.49, Cu6Sn5 4.32, Cu3Sn 1.33 µm).
Layers from top to bottom: 1 Al2O3, 2 Ni, 3 Ni-side IMC, 4 Sn-rich alloy, 5 Cu6Sn5, 6 Cu3Sn, 7 Cu.
Lines found: $`y_0`$ Al2O3/Ni, $`y_1`$ Ni/IMC, $`y_2`$ IMC/alloy, $`y_3`$ alloy/Cu6Sn5, $`y_4`$ Cu–Sn IMC/Cu, $`y_5`$ Cu6Sn5/Cu3Sn.

## 4.1 Preparation
Scale (§1.1), green bar removal (§1.2), reduction to $`P \approx 15`$ px/µm (§1.4), $`b^*`$ (and $`a^*`$ for the colour option), grey normalisation (§1.6). Then:
- $`g`$ grey, $`c = R - B`$; $`c_{12} = G_{1.2} * c`$, $`\bar c = \mathrm{Col}_{11}(G_{1.9} * c)`$.
- **Flat field.** The Cu below the stack is used as a white reference per column: $`\gamma(x) = \mathrm{med}\{ g(x,y) : y_c^0(x)+20 \le y \lt  y_c^0(x)+150\}`$, median-filtered over 51 columns, and
  ```math
  g_{flat}(x,y) = g(x,y)\,\frac{\mathrm{med}_x\,\gamma}{\gamma(x)} .
  ```
  $`F_{12} = G_{1.2} * g_{flat}`$ (fine, for edges), $`F_L = \mathrm{Col}_{11}(G_{1.9} * g_{flat})`$ (smooth, for classes). Same for $`b^*`$: $`B_{12}`$, $`B_S`$.

## 4.2 Cu line $`y_4`$
1. First guess per column: scan upward from $`y = H - 1 - 0.08H`$ and stop at the first row where three consecutive pixels have $`\bar c \lt  t`$ ($`t = 12`$ first). Median filter 5.
2. $`t_{Cu}`$ = Otsu of $`\bar c`$ within ±40 rows of that guess. Repeat step 1 with $`t_{Cu}`$.
3. Refine by DP (§3.1) in ±8 px, $`d_{max} = 2`$, $`s = 0.6`$, with
   ```math
   C(x,y) = -\max(0,\ c_{12}(x,y+1) - c_{12}(x,y-1)) - 0.5\,[\,|c_{12}(x,y) - t_{Cu}| \lt  12\,].
   ```
   The line sits where copper colour rises fastest, near the threshold.

## 4.3 Top of the Cu–Sn IMC $`y_3`$
Band: $`y_4 - 2.8P \le y \lt  y_4 - 0.3P`$ (`imcMaxUm` = 2.8 µm for the first pass). With $`\delta = F_{12}(y-2) - F_{12}(y+2)`$ (bright above, dark below):
```math
e = \min(\max(\delta,\ -0.7\,\delta),\ 8),\qquad C(x,y) = -e + h_p\,\frac{y_4(x) - y}{P},
```
$`h_p = 1.2`$ per µm: a mild pull toward a thin layer, so the first strong step above the Cu wins. A step of the other sign counts 0.7 of its size. DP with $`d_{max} = 2`$, $`s = 0.6`$, then median 3.

## 4.4 As-made or aged
Contrast of the layer just found:
```math
\kappa = \mathrm{med}_x\left[\overline{F_{12}}\big|_{[y_3 - 1.5P,\ y_3 - 0.3P)} - \overline{F_{12}}\big|_{(y_3,\ y_4)}\right].
```
If $`\kappa \gt  12`$ grey levels the sample is **aged** (a dark Cu3Sn band exists): the line just found is Cu6Sn5/Cu3Sn ($`y_5`$), and $`y_3`$ is searched again above it, in $`[\tilde y_5 - 8P,\ \max(\tilde y_5, y_5) - 0.5P]`$ ($`\tilde y_5`$ = running mean over 3 µm), with $`d_{max}=1`$, $`s = 1.0`$ and a weaker pull $`h_p = 0.2`$. If not aged, $`y_5 = y_4`$ (no Cu3Sn). The user can force either mode.

## 4.5 Al2O3/Ni line $`y_0`$
$`c_{er}`$ = median of $`F_L`$ in the ceramic band. $`y_0(x)`$ = first row in $`[0.12H, 0.45H)`$ with $`F_L \gt  c_{er} + 35`$, median filter 15.

## 4.6 Ni and the Ni-side IMC ($`y_1`$, $`y_2`$)
1. **Thresholds.** Samples $`(B_S, F_L)`$ in $`y_0 + 4 \le y \lt  y_0 + 4P`$ with $`F_L \gt  140`$.
   $`t_{NiB}`$ = midpoint of the two class means around the Otsu threshold of $`B_S`$, plus a bias (+1 as-made, −1 aged).
   $`t_{IMC}`$ = Otsu of $`F_L`$ over samples with $`B_S \lt  t_{NiB}`$ and $`F_L \gt  150`$.
   Ni: $`B_S \ge t_{NiB}`$ and $`F_L \gt  140`$. IMC: $`B_S \lt  t_{NiB}`$ and $`150 \lt  F_L \lt  t_{IMC}`$.
2. **Scan.** From $`y_0`$ downward, the Ni run (gaps of up to 3 px allowed) gives a first $`y_1`$; the IMC run after it gives $`y_2`$. Median 21; $`y_1`$ is then averaged over 3 µm.
3. **Ni thickness by DP** on $`d = y_1 - y_0 \in [0.8P, 3.5P]`$:
   ```math
   C(x,d) = -\mathrm{clip}(B_{12}(y-2) - B_{12}(y+2),\,0,\,6) + \frac{|d - \tilde d|}{P},\quad y = y_0 + d,
   ```
   ($`\tilde d`$ = median first guess), $`d_{max} = 1`$, $`s = 3`$. The Ni bottom is where $`b^*`$ drops (Ni is yellower than its IMC).
4. **Ni-side IMC thickness by DP** on $`d = y_2 - y_1 \in [0, 2.8P]`$: with $`\delta' = F_{12}(y+2) - F_{12}(y-2)`$, $`e = \min(\max(\delta', -0.7\delta'), 8)`$,
   ```math
   C(x,d) = -e + w(x)\,\frac{d}{P},\qquad w = 12 \text{ where no IMC is seen under the Ni, else } 1.2 .
   ```
   "No IMC" = mean of $`F_{12}`$ over 3 rows under $`y_1`$ differs from the IMC mean by more than 12, median-filtered over 1.5 µm. Then median 5.

## 4.7 Order, phases, thickness
- Lines are forced into order ($`y_0 \lt  y_1 \le y_2 \lt  y_3 \lt  y_4`$, $`y_3 \le y_5 \le y_4`$).
- In the alloy, `otsu3` of $`F_L`$ gives $`t_{void} \lt  t_{dark}`$: pixels below $`t_{void}`$ are voids/pull-outs, between are the dark phase. Their shares per column are averaged into `voidFrac` and `darkFrac`.
- Thickness every 0.2 µm along $`x`$ (`stepUm`): Ni $`= (y_1 - y_0)/P`$, Ni-side IMC $`= (y_2-y_1)/P`$, alloy $`= (y_3-y_2)/P`$, Cu–Sn total $`= (y_4-y_3)/P`$, total $`= (y_4 - y_0)/P`$, Cu6Sn5 $`= (y_5 - y_3)/P`$, Cu3Sn $`= (y_4 - y_5)/P`$.

## 4.8 Hand corrections — `applyCorrection`
A freehand stroke replaces the line between its first and last column (linear interpolation). A *guided* stroke is refined by DP within ±0.4 µm of the stroke ($`d_{max}=2`$, $`s=0.6`$) with an edge cost suited to the line: grey rise for $`y_0`$, $`b^*`$ drop ×3 for $`y_1`$, copper-colour rise for $`y_4`$, grey drop for $`y_5`$, absolute grey step otherwise, capped at 25.

## Parameters (defaults, `defaultParams`)
`targetPx` 15, `cerOffset` 35, `hp` 1.2, `cap` 8, `dk` 0.7, `sm` 0.6, `imcMaxUm` 2.8, `niImcMaxUm` 2.8, `stepUm` 0.2, `imc6MaxUm` 8, `hp6` 0.2, `niBiasT0` +1, `niBiasAged` −1, `sm6` 1.0, `smImc` 1.5, `smNi` 3.0, `niPrior` 1.0, `niMaxUm` 3.5.

## Limits
- Tuned on one sample (sample 3, as-made and aged 150 d at 125 °C). The ceramic band position (rows 10–16 %) and grey levels are assumptions about that layout.
- Cu6Sn5 and the Sn alloy overlap in grey, so the Cu6Sn5 top is the least certain line. Its automatic value also depends strongly on the pull $`h_{p6}`$. The stack *Sample 3, steady Cu6Sn5 line* answers this: $`y_3`$ is searched with $`0.5\,h_{p6}`$ and with $`1.5\,h_{p6}`$ (grey step plus colour step), which gives an upper line $`u`$ and a lower line $`l`$, and $`y_3 = (u + l)/2`$. Columns with $`|u - l| \gt  0.5P`$ are weak, and the mean Cu6Sn5 thickness is given for both lines. On the aged picture: 4.30 µm, between 3.82 and 4.80; mirrored 4.34 (3.59 with the single search). Hand-corrected columns count as drawn. $`y_3`$ then lies between two candidate edges, so it is a compromise and not an edge of its own.
- The aged test uses a fixed contrast of 12 grey levels.
