Head detection finds the heads of the people in an image and draws a box
around each one. Unlike a face detector, it also finds people who are seen
from the side or from behind, which makes it a good way to count the people
in an image and to see where in the frame they are. The model was trained by
the Distant Viewing Lab and is the one used by the Distant Viewing Toolkit.
Try to test it with various inputs and see how well (or not) it does!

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
