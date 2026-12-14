This page measures how a voice sounds, a hundred times a second: how high
it is (its pitch), how loud, how clear or breathy, and the resonances of the
mouth that make one vowel different from another. These are the
measurements that phoneticians make with the program Praat, and they show
the melody of speech: the rise of a question, the emphasis on a word, a
voice that becomes louder or higher with emotion. No model is needed;
everything is worked out in your browser in a second or two. Choose a
measure under the buttons; the charts follow the recording as it plays, and
clicking anywhere on them plays the recording from that moment.

### Reading the charts

The first chart shows the chosen measure over the whole recording, and the
second shows the six seconds around the moment being played. The measures
are:

- **Pitch**, in hertz (vibrations a second): how high the voice is. It is
  only measured where there is a voice, so the chart has gaps where no one
  speaks and during sounds such as *s* and *f*. Lower voices are often
  around 100 Hz and higher ones around 200 Hz.
- **Loudness**, in decibels. The numbers depend on how the recording was
  made, so compare them within a recording rather than between recordings.
- **Harmonicity**, in decibels: how much of the voice is a clear, regular
  tone rather than noise. A breathy, hoarse or rough voice has a lower
  harmonicity.
- **Formants**: the frequencies at which the mouth and throat resonate.
  The first two (F1 and F2) mostly tell which vowel is being said.
- **Centre of gravity of the spectrum**: whether the energy of the sound is
  mostly high (a bright, sharp sound, or a hissing *s*) or low (a dark,
  muffled sound).
- **Spectral tilt**: how quickly the sound weakens at higher frequencies.
  A pressed, tense voice weakens less quickly than a soft, breathy one.
- **Jitter** and **shimmer**: how much the length and the strength of each
  vibration of the vocal folds vary from one to the next, averaged over
  each stretch of voice. Higher values go with a rough or unsteady voice.

The vowel chart has a dot for every moment with a voice, placed by its
first two formants, as phoneticians draw them: vowels made at the front of
the mouth, such as the *ee* of *see*, are on the left, and open vowels, such
as the *a* of *father*, are at the bottom. The moments just played are drawn
larger. Pointing at a dot shows when it was said, and clicking it plays it.

The page measures the whole soundtrack. Music, noise, or two people
speaking at once disturb the measurements, and can be mistaken for a voice.
The Python notebook linked above can first separate the speech from
everything else, which is more reliable for recordings with music or
background noise. The download has every measurement for every hundredth of
a second, in the same columns as the `praat` annotator of the Distant
Viewing Toolkit.

### References

```
@article{Boersma93,
  author={Paul Boersma},
  title={Accurate short-term analysis of the fundamental frequency and the
    harmonics-to-noise ratio of a sampled sound},
  journal={Proceedings of the Institute of Phonetic Sciences},
  volume=17,
  pages={97--110},
  year=1993,
}
@misc{Praat,
  author={Paul Boersma and David Weenink},
  title={Praat: doing phonetics by computer},
  howpublished={\url{https://www.praat.org}},
}
```
