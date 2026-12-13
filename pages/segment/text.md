Image segmentation attempts to identify what things or elements are associated
with every pixel of an image. These can be either objects (such as with object
detection) or regions of “stuff” such as the sky, water, or grass. When the
output is produced, hovering over the image will show the predicted identity
of each group of pixels. The overall proportions for each category are shown
at the bottom of the images; pointing at one of them picks it out in the image.
Downloading the results will provide a zip file with the table of proportions
and the outline of every segment as its own image, white inside and black
outside.

### References

```
@article{DBLP:journals/corr/abs-2105-15203,
  author    = {Enze Xie and
               Wenhai Wang and
               Zhiding Yu and
               Anima Anandkumar and
               Jose M. Alvarez and
               Ping Luo},
  title     = {SegFormer: Simple and Efficient Design for Semantic Segmentation with
               Transformers},
  journal   = {CoRR},
  volume    = {abs/2105.15203},
  year      = {2021},
  url       = {https://arxiv.org/abs/2105.15203},
  eprinttype = {arXiv},
  eprint    = {2105.15203},
  timestamp = {Wed, 02 Jun 2021 11:46:42 +0200},
  biburl    = {https://dblp.org/rec/journals/corr/abs-2105-15203.bib},
  bibsource = {dblp computer science bibliography, https://dblp.org}
}
```
