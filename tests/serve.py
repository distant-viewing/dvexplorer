"""Local development server for the Distant Viewing Explorer.

Serves the repository at http://127.0.0.1:8766/dvexplorer/ (the site expects
to live under /dvexplorer) and accepts snapshots posted by tests/snapshot.js,
which it writes to tests/baseline/<page>.json.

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
        super().do_GET()

    def do_POST(self):
        match = re.fullmatch(PREFIX + r"/__snapshot/([a-z]+)", self.path)
        if match is None:
            self.send_error(404)
            return
        length = int(self.headers.get("Content-Length", 0))
        try:
            data = json.loads(self.rfile.read(length))
        except ValueError:
            self.send_error(400, "body is not JSON")
            return
        BASELINE.mkdir(parents=True, exist_ok=True)
        target = BASELINE / f"{match.group(1)}.json"
        target.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")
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
