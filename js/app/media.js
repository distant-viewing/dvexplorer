// What the video and audio tools share.

export const SAMPLE_RATE = 16000;   // what the speech models expect

// A player for the item at the top of the output. Anything inside `output`
// with the class 'seek' and a data-timestamp (in seconds) moves the player
// to that time when clicked.
export function player(item, output) {
  const video = document.createElement('video');
  video.id = 'videoPlayer';
  video.controls = true;
  video.src = item.url;
  video.play().catch(() => {});   // the browser may not allow it; that is fine
  output.append(video);

  output.addEventListener('click', (event) => {
    const target = event.target.closest('.seek');
    if (!target || !video.isConnected) return;
    video.currentTime = parseFloat(target.dataset.timestamp);
    video.play().catch(() => {});
  });
  return video;
}

// The sound of a video or audio file as samples at 16 kHz (first channel).
export async function audioSamples(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`the file could not be read (${response.status})`);
  const decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
  let audio;
  try {
    audio = await decoder.decodeAudioData(await response.arrayBuffer());
  } catch {
    throw new Error('no sound could be read from this file');
  }
  return audio.getChannelData(0);
}

// Cuts samples into pieces of at most `longest` seconds, each cut made at
// the quietest moment of the last `search` seconds of the piece, so that
// words are not cut in two. Returns [{ start, samples }], start in seconds.
export function splitAtPauses(samples, longest = 30, search = 10) {
  const limit = longest * SAMPLE_RATE;
  const step = SAMPLE_RATE / 10;   // loudness is measured over tenths of a second
  const pieces = [];
  let from = 0;

  while (samples.length - from > limit) {
    let cut = from + limit;
    let quietest = Infinity;
    for (let at = from + limit - search * SAMPLE_RATE; at + step <= from + limit; at += step) {
      let energy = 0;
      for (let i = at; i < at + step; i++) energy += samples[i] * samples[i];
      if (energy < quietest) {
        quietest = energy;
        cut = at + step / 2;
      }
    }
    pieces.push({ start: from / SAMPLE_RATE, samples: samples.slice(from, cut) });
    from = cut;
  }
  pieces.push({ start: from / SAMPLE_RATE, samples: samples.slice(from) });
  return pieces;
}
