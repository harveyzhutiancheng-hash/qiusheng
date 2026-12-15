"""Optional loopback preview of the solo client. Only serve game files."""
import os
import re
from urllib.parse import urlsplit
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class Preview(ThreadingHTTPServer):
    request_queue_size = 96


class GameFiles(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    # Keep Git metadata, deployment files and multiplayer saves private.
    def send_head(self):
        path = urlsplit(self.path).path
        if not re.fullmatch(
            r'/(?:index\.html|audio\.js|moth/(?:index\.html|(?:style|journal|frontier)\.css|'
            r'js/[a-z]+\.js|art/[a-z]+\.png)?)?', path
        ):
            self.send_error(404)
            return None
        return super().send_head()

    def log_request(self, code='-', size='-'):
        if int(code) >= 400:
            super().log_request(code, size)


if __name__ == '__main__':
    os.chdir(Path(__file__).resolve().parent)
    with Preview(('127.0.0.1', 8765), GameFiles) as server:
        print('http://127.0.0.1:8765/', flush=True)
        server.serve_forever()
