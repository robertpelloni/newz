#!/usr/bin/env python3
"""
Omnifeed / Newz Cross-Platform System Tray & Lifecycle CLI.
Provides service status, background ingestion triggering, web dashboard launcher,
and clean server shutdown management.
"""

import sys
import os
import argparse
import threading
import webbrowser
import requests
import subprocess
import time
from typing import TextIO

BACKEND_URL = os.environ.get("BACKEND_URL", "http://localhost:8000")
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3000")

def get_system_status():
    """Query backend API health and status."""
    try:
        resp = requests.get(f"{BACKEND_URL}/api/system/status", timeout=3)
        if resp.status_code == 200:
            return resp.json()
    except Exception:
        pass
    return None

def trigger_sync():
    """Trigger on-demand background sync."""
    try:
        print("[Omnifeed Tray] Triggering on-demand ingestion...")
        resp = requests.post(f"{BACKEND_URL}/api/actions/sync", timeout=15)
        if resp.status_code == 200:
            print(f"[Omnifeed Tray] Sync complete: {resp.json()}")
            return True
    except Exception as e:
        print(f"[Omnifeed Tray] Sync error: {e}")
    return False

def open_dashboard():
    """Launch dashboard in default web browser."""
    print(f"[Omnifeed Tray] Opening dashboard: {FRONTEND_URL}")
    webbrowser.open(FRONTEND_URL)

def _kill_port(port: int) -> bool:
    """Kill whatever is bound to `port` on this machine.

    Cross-platform: `fuser -k` is Linux-only and raised FileNotFoundError on
    Windows outright, killing stop_services() before it could report. The
    Windows branch resolves the listening PIDs and stops exactly those -
    port-scoped, so it only ever touches processes owning the Omnifeed ports.
    """
    if os.name == "nt":
        try:
            # netstat is instant and always present. The previous
            # Get-NetTCPConnection lookup paid PowerShell's 2-10s cold start
            # and the 10s timeout expired on a loaded box -> the port kept
            # listening while stop_services() falsely reported success
            # (caught by the v1.0.18 interactive lifecycle test).
            out = subprocess.run(
                ["netstat", "-ano", "-p", "TCP"],
                capture_output=True, text=True, timeout=10,
            )
            pids = set()
            for line in out.stdout.splitlines():
                parts = line.split()
                # TCP  <local addr>:<port>  <remote addr>:<port>  LISTENING  <pid>
                if (
                    len(parts) >= 5
                    and parts[0].upper() == "TCP"
                    and parts[1].rsplit(":", 1)[-1] == str(port)
                    and parts[3].upper() == "LISTENING"
                ):
                    pids.add(parts[4])
            for pid in pids:
                subprocess.run(["taskkill", "/PID", pid, "/F"], capture_output=True, timeout=10)
            return bool(pids)
        except Exception as e:
            print(f"[Omnifeed Tray] Port {port} kill error: {e}")
            return False
    res = subprocess.run(["fuser", "-k", f"{port}/tcp"], capture_output=True)
    return res.returncode == 0

def stop_services():
    """Gracefully terminate backend and frontend servers."""
    print("[Omnifeed Tray] Requesting graceful backend shutdown...")
    try:
        requests.post(f"{BACKEND_URL}/api/system/shutdown", timeout=3)
    except Exception:
        pass

    # Port-scoped kill (cross-platform); only Omnifeed's own ports are touched.
    # Report per-port truth: a blanket "all stopped" hid a failed kill and the
    # dashboard kept serving from a process the operator believed dead.
    results = {"backend(:8000)": _kill_port(8000), "frontend(:3000)": _kill_port(3000)}
    stopped = [name for name, ok in results.items() if ok]
    already_down = [name for name, ok in results.items() if not ok]
    if stopped:
        print(f"[Omnifeed Tray] Stopped: {', '.join(stopped)}")
    if already_down:
        print(f"[Omnifeed Tray] Not running (or already gone): {', '.join(already_down)}")

def _spawn_low_priority(cmd, **kwargs):
    """Popen at below-normal priority so heavy servers never hog the box.

    Central helper (v1.0.19): the earlier inline `**spawn_kwargs` spread
    broke Popen's overload matching for type checkers (an int kwarg bleeding
    onto `executable`), and the priority policy belongs in one place anyway.
    Windows uses the creation flag; POSIX asks for a niceness bump in the
    child before exec.
    """
    if os.name == "nt":
        kwargs["creationflags"] = 0x00004000  # BELOW_NORMAL_PRIORITY_CLASS
    else:
        kwargs["preexec_fn"] = lambda: os.nice(5)
    return subprocess.Popen(cmd, **kwargs)


def _open_log(name: str) -> TextIO:
    """Append-handle for spawn output; falls back to os.devnull so a missing
    logs/ dir or unwritable path can never block service startup (observability
    must not be load-bearing). Merges the two spawn paths' logging (v1.0.27).
    Returns a uniform text handle so callers can use `with`/close safely."""
    try:
        os.makedirs("logs", exist_ok=True)
        return open(os.path.join("logs", name), "a", encoding="utf-8")
    except OSError:
        try:
            return open(os.devnull, "w")
        except OSError:  # pragma: no cover - devnull is always available
            raise RuntimeError("no usable log target for service spawn output")


def start_services():
    """Start backend and frontend services in the background."""
    # sys.executable (not "python3"): works on Windows where python3 does not
    # exist, and respects whichever venv is running this script.
    # 127.0.0.1 default (BACKEND_HOST override): matches the CORS allowlist
    # posture - the old 0.0.0.0 exposed the unauthenticated API to the LAN.
    backend_host = os.environ.get("BACKEND_HOST", "127.0.0.1")
    # Idempotent start + stale-bind guard (v1.0.27): skip if already serving,
    # otherwise clear any half-dead listener still holding the port before
    # respawning. The slow graceful-shutdown teardown raced the respawn and
    # uvicorn died on bind - silently, because output went to DEVNULL. Spawn
    # output now lands in the log files, so the probe-failure advice below is
    # actually actionable.
    # v1.0.35: identity-aware probes. The old probe accepted any
    # `status_code < 500` listener and cheerfully reported a foreign Express
    # server squatted on :3000 as "frontend ready" (caught 2026-12-09 when that
    # false green masked a dead dashboard). Verify WHO answers, not just THAT
    # someone answers: the backend must return our /api/system/status JSON (the
    # `version` key is the fingerprint) and the frontend an HTML page. A
    # stranger on the port is reported as "foreign" - never killed (not a
    # project process) and never respawned over (the bind would fail anyway).
    def _probe(url: str, ctype: str, marker: str, timeout: float = 2.0) -> str:
        """Return "ours", "foreign", or "down" for the given endpoint."""
        try:
            r = requests.get(url, timeout=timeout)
        except Exception:
            return "down"
        if r.status_code >= 500:
            return "down"
        if ctype not in r.headers.get("content-type", ""):
            return "foreign"
        if marker and marker not in r.text:
            return "foreign"
        return "ours"

    state = _probe(f"{BACKEND_URL}/api/system/status", "application/json", "version")
    if state == "ours":
        print("[Omnifeed Tray] Backend(:8000) already serving; not respawning.")
    elif state == "foreign":
        print("[Omnifeed Tray] WARNING: :8000 answered by a FOREIGN process (not Omnifeed's API) - leaving it alone. Check the port owner before retrying.")
    else:
        _kill_port(8000)
        print("[Omnifeed Tray] Starting backend server...")
        # Fire-and-forget: the services outlive this script by design, so the
        # Popen handles are not stored (nothing consumes them). The log file
        # handle is inherited by the child, so closing it here is safe.
        logf = _open_log("backend.log")
        try:
            _spawn_low_priority(
                [sys.executable, "-m", "uvicorn", "backend.main:app", "--host", backend_host, "--port", "8000"],
                stdout=logf,
                stderr=subprocess.STDOUT,
            )
        finally:
            logf.close()
        time.sleep(2)

    # npm is a .cmd shim on Windows; subprocess needs the exact file name.
    npm = "npm.cmd" if os.name == "nt" else "npm"
    state = _probe(f"{FRONTEND_URL}/", "text/html", "")
    fport = FRONTEND_URL.rsplit(":", 1)[-1].rstrip("/")
    if state == "ours":
        print(f"[Omnifeed Tray] Frontend(:{fport}) already serving; not respawning.")
    elif state == "foreign":
        print(f"[Omnifeed Tray] WARNING: :{fport} answered by a FOREIGN process (not the Next.js dashboard) - leaving it alone. Check the port owner before retrying.")
    else:
        _kill_port(int(fport))
        print("[Omnifeed Tray] Starting frontend server...")
        logf = _open_log("next.log")
        try:
            _spawn_low_priority(
                [npm, "start", "--", "-p", fport],
                cwd="frontend",
                stdout=logf,
                stderr=subprocess.STDOUT,
            )
        finally:
            logf.close()

    # Launch != ready: npm's shim + Next boot takes ~30s here (uvicorn ~5-15s),
    # and the old sleep(2) + "Services launched successfully" declared victory
    # before anything listened (caught by the v1.0.18 lifecycle test when the
    # post-start status check still showed offline). Poll both endpoints and
    # report what is ACTUALLY serving; fail closed on the rest.
    ready: dict = {}
    states: dict = {}
    deadline = time.time() + 60
    while time.time() < deadline:
        states["backend(:8000)"] = _probe(f"{BACKEND_URL}/api/system/status", "application/json", "version")
        states[f"frontend(:{fport})"] = _probe(f"{FRONTEND_URL}/", "text/html", "")
        ready = {name: st == "ours" for name, st in states.items()}
        if all(ready.values()):
            break
        time.sleep(3)

    up = [name for name, ok in ready.items() if ok]
    down = [name for name, ok in ready.items() if not ok]
    if up:
        print(f"[Omnifeed Tray] Ready and serving: {', '.join(up)}")
    if down:
        # Distinguish "nothing listening" from "wrong tenant on the port":
        # the fix for a foreign responder is port negotiation, not a restart.
        reasons = []
        for name in down:
            st = states.get(name, "down")
            reasons.append(f"{name} ({'foreign process holds the port' if st == 'foreign' else 'not up'})")
        print(f"[Omnifeed Tray] FAILED to become ready: {', '.join(reasons)} (check logs/next.log and backend logs)")

def run_tray():
    """CLI / Interactive tray loop."""
    print("=" * 60)
    print("  OMNIFEED // NEWZ SYSTEM TRAY & OPERATIONS MANAGER")
    print("=" * 60)

    status = get_system_status()
    if status:
        print(f"Status: ONLINE (Version {status.get('version')})")
        counts = status.get('counts', {})
        print(f"Articles: {counts.get('articles', 0)} | Topics: {counts.get('topics', 0)} | Discussions: {counts.get('discussions', 0)}")
    else:
        print("Status: OFFLINE (Backend not reachable at http://localhost:8000)")

    print("-" * 60)
    print("Commands:")
    print("  [1] Open Dashboard (Web Browser)")
    print("  [2] Trigger Live Ingestion Sync")
    print("  [3] Start Servers")
    print("  [4] Stop / Quit Servers")
    print("  [5] Exit Tray CLI")
    print("-" * 60)

    # The menu used to print and RETURN - the advertised commands were
    # inoperable (no input handling existed anywhere). This loop dispatches
    # to the same functions the --start/--stop/--sync flags use. EOF (piped
    # stdin, /dev/null) and Ctrl+C exit cleanly instead of dumping a
    # traceback into the console.
    actions = {
        "1": open_dashboard,
        "2": trigger_sync,
        "3": start_services,
        "4": stop_services,
    }
    while True:
        try:
            choice = input("Select> ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\n[Omnifeed Tray] Exiting.")
            return
        if choice == "5":
            print("[Omnifeed Tray] Exiting.")
            return
        action = actions.get(choice)
        if action is None:
            print(f"[Omnifeed Tray] Unknown command: {choice!r}")
            continue
        action()
        # Refresh the status line so long ops (sync, start) show their result.
        st = get_system_status()
        print(f"[Omnifeed Tray] Status after action: {st if st else 'backend offline'}")

def run_tray_icon():
    """Windows/desktop notification-area icon (v1.0.19).

    Wraps the exact lifecycle functions the CLI flags and console menu use.
    pystray + Pillow are OPTIONAL: without them this degrades to the console
    menu instead of crashing (ops tooling stays dependency-light; install via
    scripts/requirements-ops.txt when the icon is wanted).
    """
    try:
        # Optional deps (scripts/requirements-ops.txt): intentionally guarded -
        # the CLI works without them. Marked so checkers without the ops venv
        # don't flag them as missing; runtime absence still degrades cleanly.
        import pystray  # pyright: ignore[reportMissingImports]
        from PIL import Image  # pyright: ignore[reportMissingImports]
    except ImportError as exc:
        print(f"[Omnifeed Tray] Tray icon unavailable: {exc}")
        print("[Omnifeed Tray] Install with: pip install -r scripts/requirements-ops.txt")
        print("[Omnifeed Tray] Falling back to the console menu.")
        run_tray()
        return

    # Prefer the app's real icon so the tray matches the desktop shell; fall
    # back to a generated swatch so the icon is never silently blank.
    icon_img = None
    for cand in ("frontend/src-tauri/icons/icon.png", "frontend/public/icon-192.png"):
        if os.path.exists(cand):
            icon_img = Image.open(cand)
            break
    if icon_img is None:
        icon_img = Image.new("RGB", (64, 64), "#06b6d4")

    # Callable label: pystray re-evaluates it each time the menu opens (and
    # passes the MenuItem itself - the zero-arg version crashed icon.run()'s
    # _mark_ready() on Windows, caught in logs/tray_icon.log), so the health
    # line is always current without a background poller.
    def status_text(_item):
        st = get_system_status()
        if st:
            counts = st.get("counts", {})
            return f"Status: ONLINE v{st.get('version')} - {counts.get('topics', 0)} topics"
        return "Status: OFFLINE (start servers?)"

    # Long actions (sync pipeline ~40s, start probes up to 60s) must not
    # freeze the tray's message loop -> run them on daemon threads.
    def run_async(fn):
        return lambda icon, item: threading.Thread(target=fn, daemon=True).start()

    menu = pystray.Menu(
        pystray.MenuItem(status_text, None, enabled=False),
        pystray.MenuItem("Open Dashboard", lambda icon, item: open_dashboard(), default=True),
        pystray.MenuItem("Trigger Live Ingestion Sync", run_async(trigger_sync)),
        pystray.MenuItem("Start Servers", run_async(start_services)),
        pystray.MenuItem("Stop Servers", run_async(stop_services)),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem("Exit Tray", lambda icon, item: icon.stop()),
    )

    icon = pystray.Icon("omnifeed", icon_img, "Omnifeed Ops", menu)
    print("[Omnifeed Tray] Tray icon running (right-click for controls).")
    icon.run()
    print("[Omnifeed Tray] Tray icon closed.")


def main():
    parser = argparse.ArgumentParser(description="Omnifeed System Tray & Process Manager")
    parser.add_argument("--status", action="store_true", help="Print backend system status")
    parser.add_argument("--sync", action="store_true", help="Trigger background ingestion sync")
    parser.add_argument("--open", action="store_true", help="Open frontend dashboard in browser")
    parser.add_argument("--start", action="store_true", help="Start backend and frontend")
    parser.add_argument("--stop", action="store_true", help="Stop backend and frontend")
    parser.add_argument("--daemon", action="store_true", help="Run interactive console tray loop")
    parser.add_argument("--tray", action="store_true", help="Run the desktop notification-area tray icon")

    args = parser.parse_args()

    if args.tray:
        run_tray_icon()
    elif args.status:
        st = get_system_status()
        print(st if st else "Backend is offline.")
    elif args.sync:
        trigger_sync()
    elif args.open:
        open_dashboard()
    elif args.start:
        start_services()
    elif args.stop:
        stop_services()
    else:
        run_tray()

if __name__ == "__main__":
    main()
