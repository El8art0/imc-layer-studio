# MicroStrata measurement methods

This folder describes every method MicroStrata uses to measure a cross-section picture, with the maths, so that an expert can check it.
It describes version **0.6.2**. The code is the reference: each section names the function it describes (`core.js`, `domains/<id>/detect.js`, `app.js`, `worker.js`).

| File | Content |
|---|---|
| [01-image-preparation.md](01-image-preparation.md) | Scale bar, green bar removal, levelling, resampling, colour spaces, grey normalisation, optional pre-filters |
| [02-toolbox.md](02-toolbox.md) | Shared tools: Gaussian and box filters, Otsu thresholds, distance transform, morphology, connected components |
| [03-dynamic-programming.md](03-dynamic-programming.md) | How a boundary line is found: minimum-cost path, smooth and rough penalties |
| [04-soldering-builtin.md](04-soldering-builtin.md) | Built-in detector of sample 3 (Al2O3 / Ni / IMC / Sn alloy / Cu6Sn5 / Cu3Sn / Cu) |
| [05-layer-stacks.md](05-layer-stacks.md) | General layer stacks: cues, cost functions, order of the lines, hand corrections |
| [06-edge-quality.md](06-edge-quality.md) | Weak-edge warning, edge confidence, edge options (colour, dark spots, false-colour pass) |
| [07-contours-thickness-statistics.md](07-contours-thickness-statistics.md) | Contour lines that turn back, thickness per column, statistics, outliers, false-colour views |
| [08-crimp.md](08-crimp.md) | Crimp module: terminal, crimp cavity, void rate, strands |
| [09-unet.md](09-unet.md) | U-Net: network engine, tiling, from probabilities to lines and contours |
| [10-series-report.md](10-series-report.md) | Series report: least squares, growth laws, R², charts, worked example |
| [11-derivations.md](11-derivations.md) | Where the formulas come from, step by step, with numbers to redo by hand |

## Notation
- The picture is $`I(x,y)`$ with $`x`$ the column (left to right) and $`y`$ the row (**top to bottom**: $`y`$ grows downward). Layers are stacked along $`y`$.
- $`W, H`$: width and height in pixels. $`p`$: scale in px/µm (`pxum`). After a reduction by an integer factor $`f`$, the working scale is $`P = p/f`$.
- Grey $`g = (R+G+B)/3`$. Copper cue $`c_{Cu} = R - B`$. Yellowness $`Y = (R+G)/2 - B`$.
- $`G_\sigma * u`$: Gaussian blur of $`u`$ with standard deviation $`\sigma`$ px. $`\mathrm{Box}_r`$: square running mean of radius $`r`$. $`\mathrm{Col}_w`$: running mean over $`w`$ columns of the same row.
- $`\mathrm{med}`$, $`P_q`$: median and $`q`$-quantile. In the code the median of $`n`$ sorted values is $`s_{\lfloor n/2 \rfloor}`$ (upper median when $`n`$ is even), and $`P_q = s_{\lfloor q (n-1) \rfloor}`$ unless stated.
- $`[\cdot]`$: 1 if the condition holds, else 0. $`\mathrm{clip}(v,a,b) = \min(\max(v,a),b)`$.
- "Line $`k`$" is the boundary between layer $`k`$ and layer $`k+1`$ (counted from the top); it is stored as one row $`y_k(x)`$ per column, or as a polyline when it turns back (contour).

## What is measured
- **Layers** (Soldering): thickness of each layer per column, $`t_k(x) = (y_k(x) - y_{k-1}(x))/P`$ in µm, then mean, SD, median, P10, P90, min, max over the columns, plus outliers.
- **Crimp**: void rate inside the crimp cavity, fill ratio, number of strands and their areas.

## Limits that apply everywhere
- Every threshold that is "found automatically" is learned from the picture itself. Two pictures with different lighting can give different thresholds; the values used are written in the results (`tCu`, `tNiB`, `tIMC`, line thresholds).
- Constants written in the code (for example 0.35 for a weak edge, 1.5 × IQR for outliers) are working values chosen on the author's pictures, not values from a standard. They are listed in each file.
- The scale comes from the green scale bar or from the value typed by the user. A wrong scale changes every value in µm by the same factor.
- Nothing here has been checked against an independent measurement (SEM, profilometer). The reference values used before each release show that results do not change; they are not independent measurements.
