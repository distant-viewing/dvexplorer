"""Works out the shots of the example videos for the Shot Boundary page.

The page does not look for shots itself: it shows what the shot detector of
the Distant Viewing Toolkit (the `dvt` Python module) found in each example
video, which this script writes to stored/shotboundary/<example>-short.json
in the form js/app/stored.js describes. Run it again when the example
videos in info/examples.json change.

Usage (needs `pip install dvt`): python3 tests/shots.py
"""

import json
from importlib.metadata import version
from pathlib import Path

import dvt

ROOT = Path(__file__).resolve().parent.parent
STORED = ROOT / "stored" / "shotboundary"

# the examples the page offers: `examples` of its entry in js/tools.js
SHOWN = ["blackjournal", "women", "taskmaster", "sotu", "macron"]


def main():
    examples = json.loads((ROOT / "info" / "examples.json").read_text())
    detector = dvt.AnnoShotBreaks()
    STORED.mkdir(parents=True, exist_ok=True)

    for key, example in examples.items():
        if key not in SHOWN:
            continue
        results, names = [], []
        for entry in example["short"]:
            name = entry["url"].lstrip("./")       # '../../video/a.mp4' -> 'video/a.mp4'
            fps = float(dvt.video_info(str(ROOT / name))["fps"])
            scenes = detector.run(str(ROOT / name))["scenes"]
            # dvt gives the first and last frame of each shot; a shot runs
            # from when its first frame appears until the next shot's does
            shots = [
                {"start": round(int(first) / fps, 3), "end": round((int(last) + 1) / fps, 3)}
                for first, last in zip(scenes["start"], scenes["end"])
            ]
            names.append(name)
            results.append({"duration": shots[-1]["end"], "fps": fps, "shots": shots})
            print(f"\n{name}: {len(shots)} shots", flush=True)

        file = {"model": f"dvt {version('dvt')} AnnoShotBreaks", "items": names, "variants": {"": results}}
        (STORED / f"{key}-short.json").write_text(json.dumps(file) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
