# 5. General layer stacks — `analyseStack`, `fillCost`, `dpStack` (core.js)

A layer stack is a list of layers (name, colour, typical thickness range $`[a_k, b_k]`$ µm) and, between each pair, a line with a **cue** (what marks the boundary in the picture) and its options (*smooth*, *rough*, *even*, *anchor*, *abs*). Example: the reflow stack is Solder / IMC / Ni / Cu with lines GREY_RANGE (rough), DARK_LINE (even 0.6) and COPPER (anchor).

## 5.1 Channels
At full resolution: $`g = (R+G+B)/3`$, $`c = R - B`$, $`Y = (R+G)/2 - B`$, each smoothed by a box of radius $`r = \max(1, \mathrm{round}(p/15))`$ ($`r+1`$ for $`c`$ and $`Y`$), i.e. about 1/15 µm.

## 5.2 Order of the lines
1. The **anchor** line (the line marked anchor, else the first COPPER line, else the first automatic line) is searched over the whole height.
2. Lines below the anchor are searched one after the other, each relative to the line above it: offsets $`o \in [\lfloor a_k p\rfloor, \lceil b_k p \rceil]`$ where $`k`$ is the layer between them.
3. Lines above the anchor are searched upward the same way, with negative offsets.

So every line except the anchor is found as **reference line + layer thickness**, and the thickness range of the layer is a hard limit.

## 5.3 Cost of each cue — `fillCost`
For column $`x`$ and candidate offset index $`t`$, $`y = y_{ref}(x) + o_t`$.

**COPPER / COPPER_ABOVE / REGION_BRIGHTER / REGION_DARKER** (two-class split). Threshold $`\tau`$: Otsu of $`c`$ over the whole picture (copper cues), or Otsu of $`g`$ over the search band (region cues). Each pixel is labelled "lower class" or "upper class". With a window of $`w = \mathrm{round}(2.5p)`$ px on each side,
```math
C(x,t) = \frac{1}{p}\Big(\#\{\text{lower-class pixels in } [t-w, t)\} + \#\{\text{upper-class pixels in } [t, t+w)\}\Big),
```
i.e. the length in µm of misclassified pixels near the line. Computed with a cumulative sum per column.

**GREY_RANGE** (end of the grey range of the layer next to the line already found).
1. Grey samples at distances $`d \in [0.15, 1.0)`$ µm from the reference line into the new layer give $`l = P_{5}`$, $`h = P_{90}`$, widened by 25 % of $`h - l`$ on each side.
2. Far side check: $`P_{75}`$ of the grey 0–2 µm beyond the deepest candidate. If it is brighter than the median of the layer, $`h \leftarrow \max(h, \tfrac12(\mathrm{med} + P_{75}))`$, else $`l \leftarrow \min(l, \ldots)`$.
3. Per column, $`K(d)`$ = number of pixels in $`[l, h]`$ among the first $`d`$ pixels from the reference; a dark run touching the reference line shorter than 1 µm counts as inside (dark contact line).
4. With $`w = \mathrm{round}(2p)`$:
```math
C(x,d) = \frac{1}{p}\Big[(d - K(d)) + 0.5\,\big(K(d + w) - K(d)\big)\Big],
```
µm of out-of-range pixels inside the layer plus half the µm of in-range pixels left beyond the line within 2 µm.

**STEP_BRIGHTER / STEP_DARKER / YELLOW_BELOW / YELLOW_ABOVE** (sharp edge). With $`h = \max(1, \mathrm{round}(0.1p))`$ and $`\sigma = \pm1`$ for the expected sign,
```math
\Delta(x,y) = \sigma\,[\,u(x, y + h - 1) - u(x, y - h)\,],\quad u = g \text{ or } Y,
```
```math
C = -\frac{\mathrm{clip}(\Delta,\ -0.2,\ \kappa)}{\kappa},\qquad \kappa = P_{97}(|\Delta|).
```

**DARK_LINE** (thin line darker than both sides). $`\ell(y) = g(y) - \tfrac12[g(y - h_2) + g(y + h_2)]`$, $`h_2 = \max(2, \mathrm{round}(0.2p))`$, standardised per column over the candidates: $`C = (\ell - \mu_x)/\sigma_x`$.

**MANUAL**: $`C = 0.01\,|t - t_0|`$ with $`t_0`$ at the middle of the thickness range; the line is a placeholder until drawn.

## 5.4 Path and options
The line is the minimum-cost path of §3.2 (*smooth*, *rough*, *abs*), then the *even* second pass if set. The result is $`y_k(x) = \mathrm{clip}(y_{ref}(x) + o_{t_x}, 0, H)`$.

## 5.5 Hand corrections — `corrStack`
Between the first and last column of a stroke, the cost is set to $`+\infty`$ except at the offset nearest to the stroke (freehand, forced; its cost set to 0) or within ±0.4 µm of it (guided, the picture decides inside that tolerance). The DP is then run again, so the rest of the line adapts smoothly to the correction.

## 5.6 Thickness
Per pixel column: $`t_k(x) = (y_k(x) - y_{k-1}(x))/p`$ for each inner layer; the first and last layers (above the first line, below the last) have no thickness.

## 5.7 Grain contour (stack "Reflow series: grain contour", `domains/soldering/detect.js`)
Default for the reflows since 2026-12-23; the earlier stack stays available. The IMC/Ni line uses *abs*, smooth 4. The solder/IMC line is then replaced by the outline of a region:
1. Two grey levels: $`g_L`$ = median 0.3–0.5 µm above the IMC/Ni line; $`g_S = P_{70}`$ over 3 µm beyond the maximum thickness; $`\Delta = g_S - g_L`$.
2. Pixels with $`g_L - 0.35\Delta \le g \le g_L + 0.5\Delta`$ are candidates; within 0.4 µm of the IMC/Ni line the lower limit is dropped (dark contact line).
3. Opening with a disc of radius 0.25 µm, then only what is connected to the IMC/Ni line is kept. Its upper outline is the line and may turn back; thickness as in §7.
4. No contour, and the whole line marked weak, if $`\Delta \le 3`$ grey levels or if the region reaches the maximum thickness in more than 10 % of the columns. The layer then has no value, except where its line is drawn by hand, and the layer below is marked weak.

Hand corrections are kept as drawn. An IMC under 1.2 µm is indicative only (synthetic pictures only, no hand trace of a thin IMC: error up to +0.18 µm at 1.2 µm, 0.13 µm from 1.7 µm up). Weak columns: with $`\bar g_a`$, $`\bar g_b`$ the mean grey 0.25–1 µm above and below the top crossing and $`q`$ the share of the 0.5 µm above darker than the lower limit, $`r = \mathrm{clip}((\bar g_a - \bar g_b)/\Delta, 0, 1)\,(1-q)`$; weak where its ±0.5 µm mean is below 0.35. All columns are weak if the GREY_RANGE line found first is weak over more than half the width.

## Limits
- The quality depends on the choice of cue and on the thickness ranges, which the user sets. The templates offered under "New…" are starting values; only the reflow stack has been compared to measurements (reflow report v2).
- A line inherits the errors of its reference line where its own edge is weak (thickness-space smoothing); see *abs* and the weak-edge warning (§6).
- STEP cues: the lower clip is −0.2 grey levels before division by $`\kappa`$, so a step of the wrong sign is almost not penalised.
