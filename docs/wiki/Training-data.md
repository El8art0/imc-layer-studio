# Training data

![Validated image](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/training.jpg)

To train a U-Net, you need images whose lines have been checked by a person. The app keeps them for you. The training itself happens outside the app. For now, this works for the Soldering domain only.

## Validate an image

1. Check every line of the image, and [correct](Fix-lines) those that are wrong.
2. In **1 Set up**, fill in **Sample**, and **SN** if there are several pieces. Use the same values for all the images of one piece, so that they are not used both to train and to test a model.
3. In **4 Results**, tick **Validated**. The box names the layer stack. If you have not chosen a stack for this image, the app asks you to confirm it, because the training data uses its layers.

With a [main folder](Library-and-saved-work), the image goes to its `training/` folder and is updated when you change a line. Without one, use **Training data of this image (zip)**, or **Training data of all validated images (zip)** in the library.

If you untick **Validated**, the files stay, but they are marked as not reviewed.

## What is saved

| Folder | Contents |
|---|---|
| `images/` | The levelled image |
| `labels/` | The class map: the layer number of every pixel |
| `previews/` | The same map in colour |
| `boundaries/` | The position of each line, one height per column, corrected and automatic |
| `contours/` | The full shape of each line, including where it turns back |
| `meta/` | Scale, stack, condition, sample, SN, validated or not |

## Import images from other people

1. The other person exports their **Training data** zip and sends it to you.
2. In **Library**, click **Import a contributor's zip…**
3. The images go to your main folder and appear with the mark **to check**, and their lines are loaded as corrections.
4. Open each one, check the lines, then tick **Validated**. Nothing goes to `training/` before that.

> Only share images you are allowed to share. A training zip contains the full image.
