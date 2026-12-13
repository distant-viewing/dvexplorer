// What the video and audio tools share.

const SAMPLE_RATE = 16000;   // what the speech models expect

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
