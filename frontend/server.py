"""
Adhoc Frontend Static HTTP Server
Serves the built React frontend UI (frontend/dist) on port 3000.
"""

import http.server
import socketserver
import os
import sys

PORT = 3000
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DIST_DIR = os.path.join(BASE_DIR, "dist")
DIRECTORY = DIST_DIR if os.path.isfile(os.path.join(DIST_DIR, "index.html")) else BASE_DIR


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

    def do_GET(self):
        path = self.path.split("?")[0].lstrip("/")
        target = os.path.join(DIRECTORY, path)
        if path and not os.path.exists(target):
            self.path = "/index.html"
        return super().do_GET()

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        super().end_headers()


def run():
    os.chdir(DIRECTORY)
    with socketserver.TCPServer(("127.0.0.1", PORT), Handler) as httpd:
        print(f"[Frontend Server] Running React UI from {DIRECTORY} on http://127.0.0.1:{PORT}/")
        print("[Frontend Server] Communicating with Django Backend on http://127.0.0.1:8000/")
        sys.stdout.flush()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nShutting down frontend server.")


if __name__ == "__main__":
    run()
