# 8. Crimp module — `analyseCrimp` (domains/crimp/detect.js)

Cross-section of a crimped terminal (barrel) around the wire strands. Results: **void rate** in the crimp cavity, **compaction**, **number of strands** and their areas.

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

## 8.4 Void rate and compaction
With $`\mathcal C`$ the cavity, wire $`\mathcal W = \mathcal C \cap \text{metal}`$ and voids $`\mathcal V = \mathcal C \setminus \text{metal}`$:
```math
\text{void rate} = 100\,\frac{|\mathcal V|}{|\mathcal C|}\ \%,\qquad \text{compaction} = 100\,\frac{|\mathcal W|}{|\mathcal C|}\ \%,\qquad A = N_{px}\left(\frac{f}{p}\right)^2 \mu m^2 .
```

## 8.5 Strands (watershed)
Borders between strands are thin lines whose colour differs from the strand around them (brighter or darker).
1. **Border strength.** Wire-only local mean (normalised convolution, $`R_b = \max(2, 0.35 r_S)`$):
   ```math
   \mu_X = \frac{G_{R_b} * (X\,\mathbb 1_{\mathcal W})}{G_{R_b} * \mathbb 1_{\mathcal W}},\qquad b_s = \sqrt{(L - \mu_L)^2 + 1.5^2 (a - \mu_a)^2 + 1.5^2 (b - \mu_b)^2}
   ```
   on $`G_1`$-blurred $`L^*, a^*, b^*`$.
2. **Core** = $`O_1(\mathcal W \cap \{b_s \lt  \tau_B\})`$, $`\tau_B = \max(\text{Otsu}(b_s \text{ on } [0, P_{99.5}]),\ \mathrm{med}\, b_s)`$.
3. **Inscribed radius** $`d_C`$ = distance to the core border, $`r_r = \max(2, P_{98}(d_C))`$.
4. **Seeds**: components of $`E_{\max(1.5,\,0.3 r_r)}(C_1(\text{core}))`$ with area $`\ge 0.05\pi r_r^2`$. A seed larger than $`1.6\,\min(\mathrm{med}, \pi(0.7 r_r)^2)`$ probably holds several strands joined by a faint border: it is cut at $`d_C \gt  \alpha r_r`$ for $`\alpha \in \{0.5, 0.65, 0.8\}`$ and the level giving the most pieces (each $`\ge 0.3 \times`$ the minimum area) is kept.
5. **Flooding** (priority-queue watershed, 4-connected) inside $`\mathcal W`$ with priority $`-d_C`$ on core pixels and $`1000 + b_s`$ on border pixels: every strand first fills its core from the centre, borders are shared last, along their weakest line.
6. **Merge** pieces smaller than 0.45 × median area into the neighbour with the longest common border (up to 3 passes).
7. **Bulges**: barrel-coloured pixels within $`0.6\,r_S`$ of the barrel are removed from a strand when less than 40 % of that strand has barrel colour (a strand of mostly barrel colour is a real copper strand and is kept). Pieces cut off by this step that are not the largest piece of their strand and are smaller than $`0.15\pi r_S^2`$ are removed.
8. Strand count $`n`$, areas $`A_j`$, mean and SD ($`1/(n-1)`$). Colours for display by greedy graph colouring (largest degree first), so that touching strands differ.

## 8.6 Reference values
The method is checked against stored results of six pictures before each release (regression test). These are results of the method itself, not independent counts.

## Limits
- Picture 1: copper strands lying against the copper barrel are partly missed (open point).
- Constants (1.3, 0.85, 0.35, 0.3, 0.05, 1.6, 0.45, 0.6, 0.4, 0.15) were set on these six pictures.
- The void rate depends on the metal threshold $`\tau_L`$: dark polishing stains or resin pulled into the crimp count as void.
