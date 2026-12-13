Diarization is another audio-based annotation. It attempts to identify when
different speakers are speaking in an audio recording. It is very useful for
studying film and television data, often being paired with the transcription
task. Note that the model used here begins to have trouble when the number of
speakers is large. The Python code provides some ways of addressing this issue
with larger datasets. The strip under the recording has a row for each
speaker; clicking a stretch of speech there, or in the list below, plays it.

### References

```
@inproceedings{Plaquet23,
  author={Alexis Plaquet and Hervé Bredin},
  title={{Powerset multi-class cross entropy loss for neural speaker diarization}},
  year=2023,
  booktitle={Proc. INTERSPEECH 2023},
}
@inproceedings{Bredin23,
  author={Hervé Bredin},
  title={{pyannote.audio 2.1 speaker diarization pipeline: principle, benchmark, and recipe}},
  year=2023,
  booktitle={Proc. INTERSPEECH 2023},
}
```
