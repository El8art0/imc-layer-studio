# 3. Finding a boundary line by dynamic programming

Every automatic line is the **minimum-cost path** from the left border to the right border, one row per column. The cost has a data term (the picture says "edge here") and a smoothness term (the line should not jump).

```math
\hat y = \arg\min_{y(\cdot)} \sum_{x=0}^{W-1} C(x, y_x) + \sum_{x=1}^{W-1} \Phi(y_x - y_{x-1})
```

subject to $`y_x \in [lo_x, hi_x)`$ (search band). The exact minimum is found by the Viterbi recursion
```math
A(0,y) = C(0,y),\qquad A(x,y) = C(x,y) + \min_{y'} \left[A(x-1,y') + \Phi(y - y')\right]
```
and back-tracking from $`\arg\min_y A(W-1,y)`$.

## 3.1 Band search with quadratic penalty — `dpBand` (built-in detector)
$`\Phi(d) = s\, d^2`$ for $`|d| \le d_{max}`$, $`+\infty`$ otherwise ($`d_{max}`$ = 1 or 2 px at ~15 px/µm). If no predecessor is reachable (bands that do not overlap), the path continues from the best previous row with a penalty of 50. Cost $`O(W \cdot B \cdot d_{max})`$ with $`B`$ the band height.

## 3.2 Stack lines — `dpStack`
In a layer stack the unknown is the **offset** $`t`$ from the reference line (the layer thickness, in px), not the row: $`y_k(x) = y_{ref}(x) + o_t`$. With $`u = 15/p`$ (one step in units of 1/15 µm) and $`\lambda`$ set by the line's *Smooth* value $`s`$:

- **Smooth** (default): $`\Phi(\Delta t) = 0.3\,s\,(u\,\Delta t)^2`$ for $`|\Delta t| \le M = \max(2, \mathrm{round}(p/10))`$ px, i.e. a thickness change of at most ~0.1 µm per column.
- **Rough** (`rough: true`): $`\Phi(\Delta t) = \lambda |\Delta t|`$ with $`\lambda = 0.3\,s\,u`$ and no step limit. The line may jump where the picture asks for it (rough IMC). The minimum over $`t'`$ of $`A(t') + \lambda|t - t'|`$ is computed exactly in $`O(T)`$ by one forward and one backward pass (1-D L1 distance transform):
  ```math
  F(t) = \min_{t' \le t} [A(t') - \lambda t'] + \lambda t,\qquad B(t) = \min_{t' \ge t}[A(t') + \lambda t'] - \lambda t,\qquad \min(F,B).
  ```
- **Smooth line in the image** (`abs: true`, "Smooth line"): the penalty is applied to the change of the line's own height, $`\Delta y = \Delta t + (y_{ref}(x) - y_{ref}(x-1))`$, instead of the thickness change. A weak line then no longer copies the bumps of the line it hangs from.
- **Even thickness** (`even > 0`): after a first pass, $`e \cdot |t - \tilde t| / p`$ is added to the cost ($`\tilde t`$ = median thickness of the first pass) and the path is searched again. It pulls the layer toward a constant thickness.

Because the smoothness acts on the thickness, a stack line follows the shape of its reference line where its own edge is weak. This is intended for conformal layers (plating), and is the reason for the *abs* option.

## 3.3 U-Net lines — `unetDp`
Same recursion with $`\Phi(d) = 8 d^2`$, $`|d| \le 2`$ px at the network scale (10 px/µm), see [09-unet.md](09-unet.md).

## 3.4 Contour snapping — `snapContour`
A hand-drawn contour with "snap" is resampled every pixel; each point may move along its normal by $`o \in [-T, T]`$, $`T = \mathrm{round}(0.4 p)`$. Cost $`C(i, o) = -|g(\mathbf r_i + (o+1)\mathbf n_i) - g(\mathbf r_i + (o-1)\mathbf n_i)| + 0.5|o|`$, transition $`\Phi = 6|\Delta o|`$, $`|\Delta o| \le 1`$. The two end points do not move.
