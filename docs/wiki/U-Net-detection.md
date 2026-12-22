# U-Net detection

![U-Net detection](https://raw.githubusercontent.com/El8art0/imc-layer-studio/main/docs/images/unet.jpg)

A U-Net is a neural network that learns the layers from images whose lines are already right. The app can use one instead of its automatic detection. It runs on your PC, without internet.

**No model is included.** The automatic detection stays the default, and it is the better choice until you have a model that you have tested on your own images.

## Use a model

1. In **1 Set up**, choose the layer stack of your image.
2. Under **Detection method**, choose **U-Net model**.
3. Click **Load model** and choose an `.onnx` file or a DeepImageJ `.zip`. With a [main folder](Library-and-saved-work), you can also put models in its `models/` folder and pick one from the list.
4. The model runs on the image, in about 10 to 60 seconds. **Run U-Net on this image** starts it again.
5. Check every line and correct it in [3 Fix lines](Fix-lines), as usual.

To go back, choose **Automatic**. Your corrections are kept.

## Which models work

- **Classes**: one per layer of the stack, in the same order, from top to bottom.
- **Input**: an RGB image at 10 px/µm, unless the model says otherwise. The app resizes the image by itself.
- **Format**: ONNX with 32-bit weights, made only of `Conv`, `ConvTranspose`, `MaxPool`, `Relu`, `Concat` and `Softmax`.

If a model does not fit, the app says why. A model marked as a trial shows a warning.

## Be careful

- **Measure its error first.** Compare its thicknesses with images you have corrected yourself and that were not used to train it.
- **It can be wrong and look right.** A smooth line in the wrong place is easy to miss.
- **Do not mix methods in a series.** Use the same detection for all the images you compare.
