# 6. Edge quality: weak edges and edge options

## 6.1 Weak-edge warning, built-in detector — `lineWeak`
For the alloy/Cu6Sn5 line ($`y_3`$). Per column, with $`a_0 = \max(1, \mathrm{round}(0.25P))`$, $`a_1 = \max(a_0 + 2, \mathrm{round}(P))`$, $`h = \max(2, \mathrm{round}(0.5P))`$:
```math
c(x) = \frac{1}{n}\sum_{d=a_0}^{a_1}\big[G(x, y+d) - G(x, y-d)\big],\qquad \rho(x) = \frac{1}{2h+1}\#\{|d| \le h : G(x, y+d) \lt  t_{void}\}
```
```math
r(x) = \mathrm{clip}\!\left(\frac{\mathrm{sgn}(\tilde c)\,c(x)}{|\tilde c|},\,0,\,1\right)(1 - \rho(x)),\qquad \text{weak}(x) = \Big[\overline{r}_{\pm 0.5\,\mu m}(x) \lt  0.35\Big]
```
with $`\tilde c`$ the median step along the line. A column is weak when the grey step across the line is small, of the wrong sign, or when a pore sits on the line. Hand-corrected columns are never weak. The share of weak columns is shown ("weak N %"), the line is drawn dotted there, and the results add a second mean computed on clear columns only ("On clear edges only"); the main mean, SD and percentiles still use all columns. Detection is not changed.

## 6.2 Edge confidence, stacks — `edgeConf`
For GREY_RANGE lines, with $`w = \max(3, \mathrm{round}(p))`$:
```math
r(x) = \max\!\left(0,\ \frac{\#\{\text{in-range in the last } w \text{ px of the layer}\}}{n_1} + \frac{\#\{\text{out-of-range in the next } w \text{ px}\}}{n_2} - 1\right).
```
For other cues: margin of the chosen offset over the best offset at least 0.5 µm away, $`m(x) = \min_{|u - t_x| \ge 0.5p} C(x,u) - C(x,t_x)`$, scaled by 1.5 (DARK_LINE, z-score) or 0.5 (others), clipped to [0, 1]. Then mean over ±0.5 µm; weak when below 0.35.

**Lines with a contour.** Where a line has a contour (hand contour or automatic contour), the weak-edge test is not applied to it: the results then show no weak share for that line, which means *not tested*, not *clear edge*. Exception: the grain contour (reflow default) is rated by its own test, see §5.7. In series.csv the weak-edge column is 0 when the line was tested and clear, empty when it was not tested.

## 6.3 Edge options (0.6.2, off by default) — `edgeOptions`, `stackEdgeOptions`, `fcPass`
They act on $`y_3`$ (built-in) and on GREY_RANGE stack lines.

- **Colour**: adds the $`a^*`$ step to the grey edge term:
  ```math
  e' = e + 0.6\,\kappa_{cap}\ \mathrm{clip}\!\left(\frac{s_a\,[A(y-2) - A(y+2)]}{q_a},\,-0.3,\,1\right)
  ```
  with $`s_a`$ the sign of the median $`a^*`$ step on the first line and $`q_a`$ the 90th percentile of $`|a^*|`$ steps in the band.
- **Dark spots**: pixels darker than the void threshold within ±0.3 µm give no edge reward. On weak columns (§6.1) the line is pulled toward a smooth curve $`\bar y`$ drawn through the clear columns (linear interpolation, then a 6 µm running mean): cost $`+\ w\,\kappa_{cap}\,|y - \bar y(x)|/P`$ ($`w`$ = 3 built-in, 1.5 stacks) instead of the pull toward the layer below.
- **False-colour pass** (`fcPass`): the grey levels of the layer below the line ($`m_a, s_a`$ = median and MAD) and of the layer above ($`m_b, s_b`$, brighter pixels only) are learned from the first line. Boundary $`\tau = (m_a s_b + m_b s_a)/(s_a + s_b)`$ (equal number of MADs from both), pore level $`m_{min} - 3\max(s_a, 4)`$. Each pixel is classed upper/lower/pore; the cost of a row is the number of wrongly classed pixels within 1 µm above and below it, divided by $`P`$, plus $`0.2\,h_p (y_5 - y)/P`$. DP as before.

*Status.* These options were measured side by side with the plain detection on the author's pictures; the comparison has not been reviewed yet. They stay off by default.
