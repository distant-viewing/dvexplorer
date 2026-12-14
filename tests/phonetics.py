"""Compares the measurements of js/app/phonetics.js, which the Pitch + Voice
page makes in the browser, with Praat's, as the `praat` annotator of the
Distant Viewing Toolkit makes them, on the soundtrack of an example video.

Run it with the Python of an environment that has dvt and its voice extra,
on a computer with ffmpeg and a JavaScript runtime (node, or jsc, which
comes with macOS):

    python tests/phonetics.py [video/blackjournal.mp4 ...]

For each video it prints, for each column, the median difference and the
90th percentile of the relative difference. When the port is right, the
pitch, loudness, harmonicity and spectrum agree to within rounding, the
formants to a few hertz (the resampling differs a little) and jitter and
shimmer to a few per cent (so does the placing of the pulses).
"""

import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import parselmouth

from dvt import praat

ROOT = Path(__file__).resolve().parent.parent
RATE = 16000   # the rate the page decodes sound at (js/app/media.js)
JSC = Path("/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc")

# Runs the module on raw 32-bit samples and prints its columns as JSON.
SCRIPT = """
import { measure } from '%s';
const bytes = %s;
const samples = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
const out = measure(samples, %d);
const json = {};
for (const [key, values] of Object.entries(out)) {
  json[key] = Array.from(values, (v) => (Number.isNaN(v) ? null : v));
}
%s(JSON.stringify(json));
"""


def run_js(raw: Path, work: Path) -> dict[str, np.ndarray]:
    module = (ROOT / "js" / "app" / "phonetics.js").as_uri()
    if shutil.which("node"):
        read = f"new Uint8Array((await import('node:fs')).readFileSync({json.dumps(str(raw))}))"
        script = work / "run.mjs"
        script.write_text(SCRIPT % (module, read, RATE, "console.log"))
        command = ["node", str(script)]
    elif JSC.exists():
        read = f"read({json.dumps(str(raw))}, 'binary')"
        script = work / "run.mjs"
        script.write_text(SCRIPT % (module.removeprefix("file://"), read, RATE, "print"))
        command = [str(JSC), "-m", str(script)]
    else:
        sys.exit("needs node or jsc to run the JavaScript")
    out = json.loads(subprocess.run(command, capture_output=True, check=True, text=True).stdout)
    return {k: np.array([np.nan if v is None else v for v in vs], float) for k, vs in out.items()}


def compare(video: Path) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        raw = work / "sound.f32"
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", str(video), "-ac", "1", "-ar", str(RATE),
             "-f", "f32le", str(raw)],
            check=True,
        )
        samples = np.fromfile(raw, dtype=np.float32).astype(np.float64)
        sound = parselmouth.Sound(samples, sampling_frequency=RATE)
        grid = np.arange(0, len(samples) / RATE, praat.TIME_STEP)
        reference = praat._block_frames(sound, grid)
        ours = run_js(raw, work)

    print(f"{video.name}: {len(grid)} frames")
    n = min(len(grid), len(ours["time"]))
    for key, values in reference.items():
        theirs, mine = values[:n], ours[key][:n]
        both = np.isfinite(theirs) & np.isfinite(mine)
        if both.sum() < 3:
            print(f"  {key:26s} too few values to compare")
            continue
        diff = np.abs(theirs[both] - mine[both])
        rel = diff / np.maximum(np.abs(theirs[both]), 1e-9)
        print(
            f"  {key:26s} defined {np.isfinite(theirs).sum():6d} / {np.isfinite(mine).sum():6d}"
            f"   median |difference| {np.median(diff):10.4g}"
            f"   90th percentile relative {np.quantile(rel, 0.9):7.2%}"
        )


if __name__ == "__main__":
    for name in sys.argv[1:] or ["video/blackjournal.mp4", "video/sotu.mp4"]:
        compare(ROOT / name)
