"""Single-origin preview server: static frontend + /api/v1 proxy to the backend.

Run:  python tools/serve-tunnel.py [port]        (default 4194)
Proxies /api/v1/* to 127.0.0.1:4000 and serves the site from the repo root,
so one public tunnel URL can carry both the pages and the API (same origin,
session cookies work unchanged). Used with a temporary tunnel:

    python tools/serve-tunnel.py 4194
    cloudflared tunnel --url http://127.0.0.1:4194
"""

import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from http.client import HTTPConnection

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API_HOST = "127.0.0.1"
API_PORT = 4000
HOP_BY_HOP = {
    "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
    "te", "trailers", "transfer-encoding", "upgrade", "content-length",
}


class TunnelHandler(SimpleHTTPRequestHandler):
    def _is_api(self):
        return self.path == "/api/v1" or self.path.startswith("/api/v1/")

    def _proxy(self, method):
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else None
        conn = HTTPConnection(API_HOST, API_PORT, timeout=60)
        headers = {k: v for k, v in self.headers.items()
                   if k.lower() not in HOP_BY_HOP}
        headers["Host"] = f"{API_HOST}:{API_PORT}"
        try:
            conn.request(method, self.path, body=body, headers=headers)
            resp = conn.getresponse()
            payload = resp.read()
            self.send_response(resp.status)
            for k, v in resp.getheaders():
                if k.lower() in HOP_BY_HOP or k.lower() == "set-cookie":
                    if k.lower() == "set-cookie":
                        self.send_header(k, v)  # keep session cookies
                    continue
                self.send_header(k, v)
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            if method != "HEAD":
                self.wfile.write(payload)
        except Exception as exc:  # backend down
            msg = b'{"error":{"message":"API unavailable"}}'
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(msg)))
            self.end_headers()
            self.wfile.write(msg)
            sys.stderr.write(f"proxy error: {exc}\n")
        finally:
            conn.close()

    def do_GET(self):
        if self._is_api():
            self._proxy("GET")
        else:
            super().do_GET()

    def do_HEAD(self):
        if self._is_api():
            self._proxy("HEAD")
        else:
            super().do_HEAD()

    def do_POST(self):
        self._proxy("POST")

    def do_PUT(self):
        self._proxy("PUT")

    def do_PATCH(self):
        self._proxy("PATCH")

    def do_DELETE(self):
        self._proxy("DELETE")

    def log_message(self, fmt, *args):
        pass  # quiet


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 4194
    handler = partial(TunnelHandler, directory=ROOT)
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    print(f"preview server on http://127.0.0.1:{port} (static + /api/v1 -> {API_HOST}:{API_PORT})")
    server.serve_forever()


if __name__ == "__main__":
    main()
