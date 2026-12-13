Multimodal zero-shot learning extends and combines the ideas behind object
detection and image embedding. The goal is to identify a similarity score
between a textual description and an image such that the score is large when
the description serves as a good caption for the image. Captions allow us to
search for any categories (however complex) without creating a specialized
model. Here, we first run an embedding over the entire collection and then, on
the right, allow for inputting a search string. We suggest starting with the
large example datasets as they have pre-computed embeddings and quickly show
the powerful possibilities of this approach.

### References

```
@misc{zhai2023sigmoid,
      title={Sigmoid Loss for Language Image Pre-Training}, 
      author={Xiaohua Zhai and Basil Mustafa and Alexander Kolesnikov and Lucas Beyer},
      year={2023},
      eprint={2303.15343},
      archivePrefix={arXiv},
      primaryClass={cs.CV}
}
```
