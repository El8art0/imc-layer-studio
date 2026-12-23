# 1. Image preparation

## 1.1 Scale bar — `scaleBar`, `scaleBarAnyCorner` (core.js)
The microscope writes a green T-shaped scale bar in the top-left corner (top-right on crimp pictures).

1. Search area: $`x \lt  0.25W`$, $`y \lt  0.2H`$. A pixel is green when $`G - \max(R,B) \gt  50`$.
2. The bar row $`y^*`$ is the row with the most green pixels (at least 10, else no bar).
3. End caps: a column is a cap column when at least $`h = \max(6, \lfloor H/80 \rfloor)`$ green pixels lie in rows $`[y^*-h, y^*+h)`$. $`l_0`$ is the first cap column, $`r_1`$ the last.
4. Bar length in px: $`L = (r_1 - l_0 + 1) - \mathrm{round}(0.025 (r_1 - l_0 + 1))`$, i.e. the outer length minus 2.5 % (half a cap width at each end). Without caps: $`L = 0.978 \times`$ (green run on the bar row).
5. Scale $`p = L / \ell`$ with $`\ell`$ the bar length in µm typed by the user (7.5 µm by default).

`scaleBarAnyCorner` runs the same search on the picture mirrored left-right if nothing is found on the left.

*Limits.* The factors 0.025 and 0.978 were fitted on one microscope (cap centres versus outer ends). The reflow pictures give 30.40 px/µm with this rule and 29.6 from the cap centres; the reflow report used 30.0. Type the scale when it is known.

## 1.2 Removal of the green bar — `inpaintGreen`
Green pixels, dilated by a 5×5 square, are replaced by the mean of their known neighbours in a 5×5 window (at least 3 known), repeated up to 60 times from the outside in. This only keeps the bar out of the statistics; the area is never measured.

## 1.3 Levelling — `rotateCrop` (core.js), `autoLevel` (app.js)
The interfaces must be horizontal because thickness is read per column.

- **Rotation** by $`\theta`$ (positive removes a clockwise tilt) around the centre $`(x_c, y_c)`$, bilinear interpolation:
  ```math
  x_s = (x - x_c)\cos\theta - (y-y_c)\sin\theta + x_c,\qquad y_s = (x-x_c)\sin\theta + (y-y_c)\cos\theta + y_c.
  ```
- **Crop** so that every output pixel has image on every side: margins
  $`d_x = \lceil \tfrac W2 (1-\cos|\theta|) + \tfrac H2 \sin|\theta| \rceil + 2`$, $`d_y = \lceil \tfrac H2 (1-\cos|\theta|) + \tfrac W2 \sin|\theta| \rceil + 2`$.
  The scale is unchanged (rotation keeps distances).
- **Auto level** fits a straight line $`y = a + bx`$ by least squares to the reference line (the Cu line on sample 3, the anchor line of a stack) and adds $`\arctan b`$ to the angle, limited to ±5°. Then the picture is analysed again.

## 1.4 Reduction — `downsample`
The built-in detector works at about 15 px/µm: $`f = \max(1, \mathrm{round}(p / 15))`$. Each output pixel is the mean of an $`f \times f`$ block (box reduction, no anti-alias filter beyond the block mean). The crimp module uses $`f = \max(1, \mathrm{round}(\max(W,H)/1300))`$. Layer stacks work at full resolution.

## 1.5 Colour spaces — `labA`, `labB`, `labImage`
sRGB to CIE L\*a\*b\* with the D65 white point, as ImageJ `ColorSpaceConverter`:
```math
c_{lin} = \begin{cases} c/12.92 & c \le 0.04045 \\ ((c+0.055)/1.055)^{2.4} & \text{else}\end{cases}
```
```math
\begin{pmatrix}X\\Y\\Z\end{pmatrix} = \begin{pmatrix}0.4124&0.3576&0.1805\\0.2126&0.7152&0.0722\\0.0193&0.1192&0.9505\end{pmatrix}\begin{pmatrix}R_{lin}\\G_{lin}\\B_{lin}\end{pmatrix}
```
```math
L^* = 116 f(Y/Y_n) - 16,\quad a^* = 500\,[f(X/X_n) - f(Y/Y_n)],\quad b^* = 200\,[f(Y/Y_n) - f(Z/Z_n)]
```
with $`f(t) = t^{1/3}`$ if $`t \gt  0.008856`$, else $`7.787t + 16/116`$, and $`(X_n, Y_n, Z_n) = (95.047, 100, 108.89)`$ (`labB`) or $`(0.95047, 1, 1.08883)`$ (`labImage`).
$`b^*`$ separates Ni (yellowish, high $`b^*`$) from its IMC; $`a^*`$ separates copper from tin phases.

## 1.6 Grey normalisation (sample 3 only) — `normaliseLevels`
Pictures taken with different lighting are brought to the same grey levels. For each channel $`c`$, two reference levels are measured:
- $`m_c`$ = median in the ceramic band (rows $`0.10H`$–$`0.16H`$, columns $`x \ge 0.25W`$),
- $`s_c`$ = 95th percentile in the middle band (rows $`0.35H`$–$`0.65H`$), i.e. the bright Sn alloy.

Then $`c' = a_c c + b_c`$ with $`a_c = (S_c - C_c)/\max(1, s_c - m_c)`$, $`b_c = C_c - a_c m_c`$, where $`C = (81, 88, 101)`$ and $`S = (190, 211, 224)`$ are the levels of the reference picture. $`b^*`$ is computed **before** this step.

*Limit.* The bands assume the sample-3 layout (ceramic on top, alloy in the middle). Layer stacks do not use this step; the reflow series used its own normalisation (Ni → 120, solder → 185) in the report scripts, not in the app.
