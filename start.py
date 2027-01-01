"""One command to set up and run Orion:  python start.py"""
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).parent
MODEL = "qwen3.5:4b"
NEEDS = {
    "uv": "https://docs.astral.sh/uv/",
    "node": "https://nodejs.org (version 22.22 or newer)",
    "npx": "https://nodejs.org",
    "ollama": "https://ollama.com",
}


def cmd(name, *args):
    return [shutil.which(name) or name, *args]


def run(args, folder=ROOT):
    if subprocess.run(args, cwd=folder).returncode:
        sys.exit("\nThat step failed. Copy the error above and send it to me.")


def up(url):
    try:
        urllib.request.urlopen(url, timeout=2)
        return True
    except OSError:
        return False


def wait_for(url, name):
    for _ in range(180):
        if up(url):
            return
        time.sleep(1)
    sys.exit(f"{name} did not start. Copy the messages above and send them to me.")


missing = [f"  {n}: install from {u}" for n, u in NEEDS.items() if not shutil.which(n)]
if missing:
    sys.exit("Install these first, then run this again:\n" + "\n".join(missing))

running = []
try:
    if not up("http://127.0.0.1:11434"):
        running.append(subprocess.Popen(cmd("ollama", "serve")))
        wait_for("http://127.0.0.1:11434", "Ollama")
    run(cmd("ollama", "pull", MODEL))
    run(cmd("uv", "sync", "--extra", "server", "--extra", "speech", "--extra", "voice"))
    for folder in ("frontend", "browser"):
        run(cmd("npx", "-y", "npm@11", "install"), ROOT / folder)
    if not (Path.home() / ".orion" / "config.toml").exists():
        run(cmd("uv", "run", "orion", "init"))
    # --no-sync keeps the extras installed above.
    running.append(
        subprocess.Popen(cmd("uv", "run", "--no-sync", "orion", "serve"), cwd=ROOT)
    )
    running.append(
        subprocess.Popen(cmd("npx", "vite", "--port", "5173", "--strictPort"), cwd=ROOT / "frontend")
    )
    wait_for("http://127.0.0.1:8000/health", "The Orion server")
    wait_for("http://localhost:5173", "The Orion screen")
    subprocess.run(cmd("npx", "electron", "."), cwd=ROOT / "browser")
finally:
    for process in running:
        process.terminate()
