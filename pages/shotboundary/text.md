Shot boundary detection is the task of identifying where a video transitions
from one shot to another. Transitions can be a hard cut (the most common type,
showing a sudden break from one shot to the next) or a transition shot such as
a fade-in or cross-fade. The algorithm used in the explorer is simple, taking
the differences in pixels from one frame to the next. More accurate methods,
which have not yet been ported to the web, are shown in the Python code.
The strip under the video shows the shots along its length; clicking a shot
there, or its first frame below, plays the video from the start of the shot.
Downloading the results will provide a zip file with one frame from each shot.
You can use these images in any of the image-based annotations above.

### References

```
@article{soucek2020transnetv2,
    title={TransNet V2: An effective deep network architecture for fast shot transition detection},
    author={Sou{\v{c}}ek, Tom{\'a}{\v{s}} and Loko{\v{c}}, Jakub},
    year={2020},
    journal={arXiv preprint arXiv:2008.04838},
}
```
