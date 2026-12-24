# 8. Crimp module — `analyseCrimp` (domains/crimp/detect.js)

Cross-section of a crimped terminal (barrel) around the wire strands. Results: **void rate** in the crimp cavity, **fill ratio**, **number of strands** and their areas.

## 8.1 Preparation
- Reduction to about 1300 px on the long side: $`f = \max(1, \mathrm{round}(\max(W,H)/1300))`$, $`P = p/f`$.
- CIE L\*a\*b\* (§1.5). The green scale bar ($`G \gt  R + 40`$ and $`G \gt  B + 40`$, dilated by 3 px) is left out.
- $`L_s = G_1 * L^*`$, $`A_s = G_{1.5} * a^*`$, $`B_s = G_{1.5} * b^*`$.

## 8.2 Metal, terminal, strands
1. **Metal**: $`L_s \gt  \tau_L`$, $`\tau_L`$ = Otsu of $`L_s`$ on [0, 100]. Body = largest component of $`C_2(\text{metal})`$ with holes filled; metal is kept inside the body only.
2. **Two colours** (copper-like terminal vs tinned or other strands): 2-means on standardised $`(a^*/\sigma_a, b^*/\sigma_b)`$ of the metal, started at the 5th and 95th percentiles, 15 iterations (Lloyd).
3. The **terminal** class is the one that holds most of the rim of the body (body minus its erosion by 6 px). Terminal = largest component of $`O_2(\text{terminal class})`$.
4. **Strand radius** $`r_S = \max(3, P_{99.5}\sqrt{D})`$, $`D`$ the squared distance inside the strand class: the largest inscribed radius, robust to a few outliers.

## 8.3 Crimp cavity
1. $`T_c = C_{12}(\text{terminal}) \cup \text{terminal}`$ closes small gaps in the barrel.
2. Strands touching the barrel wall have the same colour as the barrel on copper-on-copper crimps. To keep them out of the wall, the barrel is **opened** with radius $`r = \mathrm{round}(1.3\,r_S)`$, halved until the largest component of $`O_r(T_c)`$ keeps more than 85 % of $`T_c`$.
3. Cavity = (filled opened barrel) minus (opened barrel), largest component, then refined: within 6 px of it, pixels that are not barrel or have strand colour are added; holes are filled.
4. **Narrow dark tips** between the folds of the barrel: non-metal pixels enclosed by the filled $`T_c`$, not in the barrel, within $`\max(4, 0.8 r_S)`$ of the cavity, and in a component that touches the cavity, are added.

## 8.4 Void rate and fill ratio
With $`\mathcal C`$ the cavity, wire $`\mathcal W = \mathcal C \cap \text{metal}`$ and voids $`\mathcal V = \mathcal C \setminus \text{metal}`$:
```math
\text{void rate} = 100\,\frac{|\mathcal V|}{|\mathcal C|}\ \%,\qquad \text{fill ratio} = 100\,\frac{|\mathcal W|}{|\mathcal C|}\ \%,\qquad A = N_{px}\left(\frac{f}{p}\right)^2 \mu m^2 .
```

The fill ratio was called "compaction" in the first test versions. It was renamed because USCAR-21 uses that word for the area reduction $`100\,(1 - S_1/S_0)`$, which is not measured here.

Last step, for both strand methods below: the crimp is one connected region (pores of the barrel that do not touch it are dropped), and, except in 8.6, ragged wall pixels lost by $`O_3(\mathcal C)`$ are given back to the barrel.

If no closed cavity is found with the automatic $`\tau_L`$, the values $`\tau_L + 3, -3, +6, -6`$ are tried in that order. The table then shows **Void to check** with the shift used.

## 8.5 Strands of another colour than the barrel
Used when at most half of $`\mathcal W`$ has the barrel colour. Borders between strands are thin lines whose colour differs from the strand around them (brighter or darker).
1. **Border strength.** Wire-only local mean (normalised convolution, $`R_b = \max(2, 0.35 r_S)`$):
   ```math
   \mu_X = \frac{G_{R_b} * (X\,\mathbb 1_{\mathcal W})}{G_{R_b} * \mathbb 1_{\mathcal W}},\qquad b_s = \sqrt{(L - \mu_L)^2 + 1.5^2 (a - \mu_a)^2 + 1.5^2 (b - \mu_b)^2}
   ```
   on $`G_1`$-blurred $`L^*, a^*, b^*`$.
2. **Core** = $`O_1(\mathcal W \cap \{b_s \lt  \tau_B\})`$, $`\tau_B = \max(\text{Otsu}(b_s \text{ on } [0, P_{99.5}]),\ \mathrm{med}\, b_s)`$; $`d_C`$ = distance to the core border, $`r_r = \max(2, P_{98}(d_C))`$.
3. **Seeds, too many on purpose**: peaks of $`d_C`$ above $`0.2\,r_r`$, at least $`\max(2, 0.4\,r_r)`$ apart. A border with gaps still has a seed on each side.
4. **Flooding** (priority queue, 4-connected) inside $`\mathcal W`$ with priority $`b_s`$: the floods meet on the border lines.
5. **Joining.** Strength of the limit between two pieces = median of $`b_s`$ along it, so gaps in a real border do not matter. The weakest limit is removed first, again and again; the strength counts 0.3 times when one piece is smaller than $`0.25\,\pi r_r^2`$.
6. **Where to stop**: at the biggest relative jump in strength, from noise inside a strand to a real border, between 2 pieces and $`1.6\,|\mathcal W| / (1.15\,\pi r_r^2)`$ pieces. Strands of one wire have about the same area, so states where the pieces are regular (SD below 20 % of the mean, pieces under 0.3 × the usual area left out) are preferred.
7. **Cut-off pieces** below 0.45 × the median area are joined to the neighbour with the weakest limit.
8. **Bulges**: barrel-coloured pixels within $`0.6\,r_S`$ of the barrel are removed from a strand when less than 40 % of that strand has barrel colour. Pieces cut off by this step that are not the largest piece of their strand and are smaller than $`0.15\pi r_S^2`$ are removed.

## 8.6 Strands of the same metal as the barrel — `platedStrands`
Used when more than half of $`\mathcal W`$ has the barrel colour (copper wire in a copper barrel). Colour cannot separate them, but each strand is outlined by its thin plating.
1. **Plating strength** $`p_s`$ = shift of $`(a^*, b^*)`$ ($`G_{0.7}`$-blurred) from the local barrel-colour mean ($`\sigma = 12`$ px), projected on the direction from the barrel colour to the other colour class. Threshold $`\tau_p`$ = Otsu of $`p_s`$ in $`\mathcal W`$ on $`[0, P_{99}]`$.
2. **Strand radius** $`R`$ = area-weighted median inscribed radius of the bare pieces ($`p_s \lt  \tau_p`$) in $`\mathcal W`$.
3. **Strands** = pieces of bare metal within $`3R`$ of the cavity, eroded by $`\max(1.5, 0.25R)`$, that do not reach the edge of that zone and have an inscribed radius of 0.5 to 1.6 $`R`$. A piece that reaches the edge is the barrel.
4. **Worn plating**: pieces still joined to the barrel are cut with erosions of 0.4, 0.55 and 0.7 $`R`$. One is kept only if at least 70 % of its outline is plating, void or another strand.
5. Each strand grows back over its bare metal, then by 3 px over its plating. Tin lying in the cavity is neither strand nor void. Dark specks wholly inside a strand belong to it.

## 8.7 Marks by hand, areas, warnings
- **Pick strand** marks are applied in order on a copy of the automatic result: a click confirms or adds a strand, two clicks in one cell split it, a stroke joins cells, Shift+click removes a strand.
- Strand count $`n`$, areas $`A_j`$, mean and SD ($`1/(n-1)`$). Colours for display by greedy graph colouring (largest degree first), so that touching strands differ.
- **Strands to check** is shown when the SD of the areas is above 20 % of the mean, when the mean strand radius is below 12 px at the working resolution, or when there is only one strand. It is not shown once every strand has been marked by hand.

## 8.8 Reference values
The method is checked against stored results of six pictures before each release (regression test). These are results of the method itself, not independent counts.

## Limits
- Strands of the same metal as the barrel need a visible plating line.
- A wire with strands of clearly different sizes breaks the equal-area rules (8.5, steps 6 and 7), and "Strands to check" relies on them too.
- The constants were set on these six pictures.
- The void rate depends on the metal threshold $`\tau_L`$: dark polishing stains or resin pulled into the crimp count as void, and so do barrel pores that touch the cavity.
- The void rate covers the whole cavity, corners and folds included. A void rate inside the strand hull is not computed yet.
