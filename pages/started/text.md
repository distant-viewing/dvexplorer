The Distant Viewing Explorer can be used directly in your browser without
additional setup or logins. Each available model can be selected using the
menu on the left. The models are grouped by the type of data they work with.
While our focus is applications to still and moving images, we include several
models working with text that are useful for studying associated textual data,
such as subtitles, reviews, and image captions. Feel free to go through the
models in order or jump around to those you are interested in.

Each model page is organized in a consistent format to make it easier to use
and navigate. For each model, we have a short description of what it is
designed to do. A Learn More tag above the description toggles a longer
discussion of the model, along with citations and possible applications. Below
the description are four buttons.

The “Load Example” button (a good place to start) shows several example
datasets you can select. Most pages open with a small example already shown.
The results for the examples were saved ahead of time, so you can look at
them, and save them with the “Download Output” button, without downloading
the model. The image collections have a smaller set and, on most pages, a
larger one to choose from.

To use your own data, or to ask for something that was not saved, click the
“Load Model” button, which downloads the model files. The first time
downloading the files may take a minute or two to finish, with subsequent
loading usually faster through cached model versions. The model load progress
can be seen in the progress bar directly below the buttons. Models run on your
computer's graphics card when the browser allows it, which is much faster,
and on its processor otherwise; the line above the progress bar says which is
being used. The “Upload Files” button then lets you select your own files;
for images, you can select a set of images within the same directory. If you
choose files before the model has loaded, they are processed as soon as it is
ready. The text-based models also allow you to enter your input directly
through the input box on the right-hand side of the screen.

When the model runs, its progress is shown in the second progress bar. For
video inputs, the video will start playing as the model runs. The results
will be visible on the right when the model is finished, and the “Download
Output” button saves them locally to your machine. The download format will
depend on the model selected.

The Embedding and Zero-Shot models feature an additional layer of
interactivity, allowing users to further search and explore the results after
they are produced. Instructions for these are given on the individual pages.

### Going further with Python

The Explorer is meant for trying a model out on a handful of files. If you
find a specific model useful and want to apply it to a larger collection, or
adapt it, the Python tag under the model name is the next step. It opens a
notebook in [Google Colab](https://colab.research.google.com/), a free
service that runs Python in your browser on Google's computers, so there is
nothing to install; you only need a Google account. Each notebook runs the
same model as its page using our Python library, the
[Distant Viewing Toolkit](https://github.com/distant-viewing/dvt) (**dvt**),
on the same example collections or on files that you upload, and returns the
results as tables that you can save. No prior knowledge of Python is assumed:
the notebooks explain each step and can be run by clicking through them.

We are moving the Python material to these notebooks one page at a time.
Until a page has its notebook, its Python tag opens the page for that model
in our earlier set of tutorials,
[Distant Viewing Scripts](https://distantviewing.org/dvscripts/).
