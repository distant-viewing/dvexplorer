Head detection finds the heads of the people in an image and draws a box
around each one. Unlike a face detector, it also finds people who are seen
from the side or from behind, which makes it a good way to count the people
in an image and to see where in the frame they are. The model was trained by
the Distant Viewing Lab and is the one used by the Distant Viewing Toolkit.
Try to test it with various inputs and see how well (or not) it does!

### In Python

The Python tag above opens a notebook in Google Colab that runs this model
on the example collections, or on your own images, with the Distant Viewing
Toolkit. Nothing needs to be installed.

On your own computer, the same model can also be run directly with the
[Ultralytics](https://docs.ultralytics.com/) library, installed with
`pip install ultralytics`. This prints a line for every head found in
`photo.jpg`:

```
from ultralytics import YOLO

# the head detector of the Distant Viewing Toolkit
model = YOLO(
    "https://huggingface.co/distant-viewing/dvt-models/resolve/main/yolo26l_heads.pt"
)

# conf is the lowest score to keep, as with the slider on this page
result = model("photo.jpg", conf=0.25)[0]

# for every head: its score, then the corners of its box as fractions of
# the image's width and height
for box in result.boxes:
    xmin, ymin, xmax, ymax = box.xyxyn[0].tolist()
    print(f"{box.conf.item():.2f}", xmin, ymin, xmax, ymax)
```

### References

The model is a YOLO26 detector trained with the
[Ultralytics](https://docs.ultralytics.com/models/yolo26/) library.

```
@software{yolo26_ultralytics,
  author  = {Glenn Jocher and Jing Qiu},
  title   = {Ultralytics YOLO26},
  year    = {2026},
  url     = {https://github.com/ultralytics/ultralytics},
  license = {AGPL-3.0}
}
```
