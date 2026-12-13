This page finds whatever you describe in an image. Type one or more words or
short phrases, with commas between them, and two models work one after the
other: the first draws a box around everything that matches each phrase, and
the second fills in the exact outline of the thing inside each box. Nothing
has to come from a fixed list of classes, so you can ask for a "cowboy hat" or
a "traffic light" as easily as for a "person". You can also click anywhere on
an image to outline whatever is at that spot. Everything found is listed
under the image, and pointing at an entry of the list picks it out in the
image. Downloading the results will provide a zip file with the table of what
was found and each outline as its own image, white inside and black outside.
The model will sometimes find
things that are not there, most often when nothing in the image matches the
phrase; raising the lowest score removes the weaker matches. These are large
models: on a computer where they cannot use the graphics card, expect to wait
ten seconds or more for every phrase. Try to test it with various inputs and
see how well (or not) it does!

### In Python

The same two models can be run with the
[Transformers](https://huggingface.co/docs/transformers) library, installed
with `pip install transformers torch pillow`. This prints a line for
everything found in `photo.jpg`. The scores differ a little from those on
this page, which asks the first model about each phrase on its own.

```
import torch
from PIL import Image
from transformers import (
    AutoModelForZeroShotObjectDetection,
    AutoProcessor,
    Sam2Model,
    Sam2Processor,
)

image = Image.open("photo.jpg").convert("RGB")

# what to look for: lower case, each thing followed by a full stop
text = "horse. person. dog."

# the first model draws a box around everything that matches the text
finder_processor = AutoProcessor.from_pretrained("IDEA-Research/grounding-dino-tiny")
finder = AutoModelForZeroShotObjectDetection.from_pretrained(
    "IDEA-Research/grounding-dino-tiny"
)
inputs = finder_processor(images=image, text=text, return_tensors="pt")
with torch.no_grad():
    outputs = finder(**inputs)
found = finder_processor.post_process_grounded_object_detection(
    outputs,
    inputs.input_ids,
    threshold=0.3,
    text_threshold=0.3,
    target_sizes=[image.size[::-1]],
)[0]

# the second model fills in the outline of the thing inside each box
outliner_processor = Sam2Processor.from_pretrained("facebook/sam2.1-hiera-tiny")
outliner = Sam2Model.from_pretrained("facebook/sam2.1-hiera-tiny")
inputs = outliner_processor(
    images=image, input_boxes=[found["boxes"].tolist()], return_tensors="pt"
)
with torch.no_grad():
    outputs = outliner(**inputs, multimask_output=False)
masks = outliner_processor.post_process_masks(
    outputs.pred_masks, inputs["original_sizes"]
)[0]

# for everything found: what it is, its score, the corners of its box in
# pixels, and the share of the image that its outline covers
for label, score, box, mask in zip(
    found["text_labels"], found["scores"], found["boxes"], masks
):
    corners = [round(value) for value in box.tolist()]
    print(label, f"{score.item():.2f}", corners, f"{mask.float().mean().item():.3f}")
```

### References

The boxes come from Grounding DINO (the "tiny" version) and the outlines from
Segment Anything 2.1 (also its "tiny" version).

```
@inproceedings{liu2024grounding,
  title     = {Grounding DINO: Marrying DINO with Grounded Pre-Training for
               Open-Set Object Detection},
  author    = {Liu, Shilong and Zeng, Zhaoyang and Ren, Tianhe and Li, Feng and
               Zhang, Hao and Yang, Jie and Jiang, Qing and Li, Chunyuan and
               Yang, Jianwei and Su, Hang and Zhu, Jun and Zhang, Lei},
  booktitle = {European Conference on Computer Vision},
  year      = {2024}
}
```

```
@article{ravi2024sam2,
  title   = {SAM 2: Segment Anything in Images and Videos},
  author  = {Ravi, Nikhila and Gabeur, Valentin and Hu, Yuan-Ting and
             Hu, Ronghang and Ryali, Chaitanya and Ma, Tengyu and
             Khedr, Haitham and R{\"a}dle, Roman and Rolland, Chloe and
             Gustafson, Laura and Mintun, Eric and Pan, Junting and
             Alwala, Kalyan Vasudev and Carion, Nicolas and Wu, Chao-Yuan and
             Girshick, Ross and Doll{\'a}r, Piotr and Feichtenhofer, Christoph},
  journal = {arXiv preprint arXiv:2408.00714},
  year    = {2024}
}
```
