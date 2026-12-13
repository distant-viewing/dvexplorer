"""Local development server for the Distant Viewing Explorer.

Serves the repository at http://127.0.0.1:8766/dvexplorer/ (the site expects
to live under /dvexplorer) and accepts snapshots posted by tests/snapshot.js,
which it writes to tests/baseline/<page>.json, and the results of examples
posted by tests/store.js, which it writes to stored/<tool>/<key>.json.

Usage: python3 tests/serve.py [port]
"""

import json
import re
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PREFIX = "/dvexplorer"
BASELINE = ROOT / "tests" / "baseline"
STORED = ROOT / "stored"


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def do_GET(self):
        if not self.path.startswith(PREFIX + "/"):
            self.send_response(302)
            self.send_header("Location", PREFIX + "/")
            self.end_headers()
            return
        self.path = self.path[len(PREFIX):]
        if not self.send_range():
            super().do_GET()

    def send_range(self):
        """Answer a request for part of a file, which browsers need in order
        to move around in a video. Returns False if this is no such request."""
        match = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
        path = Path(self.translate_path(self.path))
        if match is None or not path.is_file():
            return False
        size = path.stat().st_size
        first, last = match.groups()
        if first == "":                       # the last N bytes
            start, end = max(0, size - int(last or 0)), size - 1
        else:
            start, end = int(first), min(int(last or size - 1), size - 1)
        if start > end:
            self.send_error(416)
            return True
        self.send_response(206)
        self.send_header("Content-Type", self.guess_type(str(path)))
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Content-Length", str(end - start + 1))
        self.end_headers()
        with path.open("rb") as file:
            file.seek(start)
            try:
                self.wfile.write(file.read(end - start + 1))
            except (BrokenPipeError, ConnectionResetError):
                pass
        return True

    def do_POST(self):
        snapshot = re.fullmatch(PREFIX + r"/__snapshot/([a-z-]+)", self.path)
        stored = re.fullmatch(PREFIX + r"/__stored/([a-z]+)/([a-z-]+)", self.path)
        if snapshot is None and stored is None:
            self.send_error(404)
            return
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length)
        try:
            data = json.loads(body)
        except ValueError:
            self.send_error(400, "body is not JSON")
            return
        if snapshot:
            target = BASELINE / f"{snapshot.group(1)}.json"
            text = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
        else:
            # results for an example, kept as they were sent (see tests/store.js)
            target = STORED / stored.group(1) / f"{stored.group(2)}.json"
            text = body.decode("utf-8") + "\n"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding="utf-8")
        self.send_response(204)
        self.end_headers()

    def end_headers(self):
        # always serve fresh files while developing
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8766
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"Serving {ROOT} at http://127.0.0.1:{port}{PREFIX}/", flush=True)
    server.serve_forever()
