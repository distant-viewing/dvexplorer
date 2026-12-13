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
