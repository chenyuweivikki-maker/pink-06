#!/usr/bin/env python3
"""
粉领 06 · 本地静态服务器
- 只监听 127.0.0.1，不暴露敏感文件
- 无第三方依赖

用法：
    python3 server.py                 # http://127.0.0.1:4174，会尝试打开浏览器
    python3 server.py --port 8080
    python3 server.py --no-open
"""

from __future__ import annotations

import argparse
import threading
import time
import urllib.parse
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DEFAULT_PORT = 4174
BLOCKED_PARTS = {".env", ".git", ".env.local", "__pycache__", "server.py", "start.command", "desktop"}


class Pink06Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def do_GET(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        path = urllib.parse.unquote(parsed.path)
        parts = [part for part in Path(path).parts if part not in ("/", "\\")]
        if any(part.startswith(".") or part in BLOCKED_PARTS for part in parts):
            self.send_error(404)
            return
        super().do_GET()

    def end_headers(self) -> None:
        # 本地开发不吃缓存，改完刷新就能看到。
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()

    def log_message(self, fmt: str, *args) -> None:
        print(f"[粉领06] {self.address_string()} {fmt % args}")


def main() -> None:
    parser = argparse.ArgumentParser(description="粉领 06 本地服务器")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--no-open", action="store_true")
    args = parser.parse_args()

    server = ThreadingHTTPServer(("127.0.0.1", args.port), Pink06Handler)
    url = f"http://127.0.0.1:{args.port}/"
    print(f"粉领 06 已启动：{url}")
    print("按 Ctrl+C 停止。")
    if not args.no_open:
        threading.Thread(target=lambda: (time.sleep(0.45), webbrowser.open(url)), daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止。")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
