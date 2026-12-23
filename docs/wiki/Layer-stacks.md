# Layer stacks

A stack describes your sample: its layers from top to bottom, and how to find each line between them.

![Stack editor](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/stack_editor.jpg)

## Make your own

1. In **1 Set up**, click **New…** and pick an example close to your sample, or **Duplicate** to start from an existing stack.
2. List the layers from top to bottom. Give each one a realistic **Min** and **Max** thickness: the search stays inside this range. The first and last layers are not measured.
3. Choose a method for each line.
4. Tick **Start here** for the clearest line, often the copper. The others are found from it, one after the other.
5. Click **Save stack**.

## Example stacks

![Example stacks](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/stack_examples.jpg)

| Example | Tested on real images? |
|---|---|
| Solder on Ni-plated Cu | Yes, on the reflow samples |
| Al₂O₃ / Ni / IMC / Sn / Cu₆Sn₅ / Cu₃Sn / Cu, general methods | Yes, on sample 3. Ni comes out about 0.8 µm too thick, so use the built-in stack for sample 3 itself |
| SAC solder on Cu, aged | Only on the copper side of the aged sample 3, where it gives values that are too high |
| SAC solder on Cu, as reflowed | No |
| Solder on ENIG | No |
| Die backside Ti / Ni / Ag, soldered | No |

The thickness limits are typical starting values, not measurements. **Check every line before you use the results of an untested example.**

## Detection methods

| Method | Use it when |
|---|---|
| **Copper colour starts / ends** | The layer below or above is copper. Very reliable |
| **Change of grey: brighter / darker below** | The two layers have clearly different greys |
| **End of the grey range of the layer already found** | An IMC meets a solder with dark particles |
| **Sharp edge: brighter / darker below** | There is a clear, narrow step |
| **Thin dark line** | A dark line separates the layers, such as IMC / Ni |
| **Colour edge: yellower above / below** | The greys are close but the tint differs, such as Ni over its IMC |
| **Trace by hand** | No method works. You draw the line in [Fix lines](Fix-lines) |

## Fine tuning

- **Smooth**: higher gives a flatter line.
- **Rough**: allows steep steps, for scallops.
- **Smooth line**: smooths the line itself instead of the layer thickness. Try it when a faint line copies the bumps of the line next to it. Off by default.
- **Keep even**: pulls the line towards the typical thickness of the layer. 0 turns it off.

## Share a stack

Stacks are kept in your browser. **Export file** in the editor saves an `.imcstack` file, and **Import file…** loads one. The format is the same as in the Fiji IMC Layer Panel. Two examples are in `exports/stacks` in the zip.
