"""Edge CDP (:9222) UI audit for the Omnifeed dashboard.

Attaches telemetry listeners BEFORE navigation (Runtime/Log/Network/Page),
sweeps the interactive controls on the unified dashboard, and writes a
machine-readable report to logs/cdp_audit_report.json.

Safety: controls matching DESTRUCTIVE_RE are enumerated but NOT clicked —
they are covered by the labeled API sweep instead (qa_api_sweep.py).
"""

import asyncio
import json
import re
import sys
import time
import urllib.request

import websockets

CDP = "http://127.0.0.1:9222"
TARGET_URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000/"
DESTRUCTIVE_RE = re.compile(r"wipe|clear all|delete all|erase|reset all|shutdown|purge|quit server|^quit$", re.I)

console_events = []
log_events = []
net_failures = []
page_events = []


def http_json(url, method="GET"):
    req = urllib.request.Request(url, method=method)
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode())


def open_target(url):
    # Chrome 111+ requires PUT for /json/new; older builds accept GET.
    for method in ("PUT", "GET"):
        try:
            return http_json(f"{CDP}/json/new?url={url}", method=method)
        except Exception:
            continue
    raise RuntimeError("could not open a new CDP target")


async def audit():
    target = open_target(TARGET_URL)
    ws_url = target["webSocketDebuggerUrl"]
    report = {"target": TARGET_URL, "tab_id": target["id"]}

    async with websockets.connect(ws_url, max_size=20 * 1024 * 1024) as ws:
        seq = 0

        async def send(method, params=None):
            nonlocal seq
            seq += 1
            await ws.send(json.dumps({"id": seq, "method": method, "params": params or {}}))
            return seq

        # Telemetry listeners must be live before any navigation happens.
        await send("Runtime.enable")
        await send("Log.enable")
        await send("Network.enable")
        await send("Page.enable")

        async def pump(seconds):
            end = time.time() + seconds
            while time.time() < end:
                try:
                    raw = await asyncio.wait_for(ws.recv(), timeout=max(0.1, end - time.time()))
                except asyncio.TimeoutError:
                    break
                msg = json.loads(raw)
                m = msg.get("method", "")
                p = msg.get("params", {})
                if m == "Runtime.consoleAPICalled" and p.get("type") in ("error", "warning", "assert"):
                    console_events.append({
                        "type": p.get("type"),
                        "text": " ".join(str(a.get("value", a.get("description", "")))
                                         for a in p.get("args", []))[:500],
                    })
                elif m == "Runtime.exceptionThrown":
                    d = p.get("exceptionDetails", {})
                    console_events.append({
                        "type": "exception",
                        "text": str(d.get("text", ""))[:300] + " " +
                                str(d.get("exception", {}).get("description", ""))[:500],
                    })
                elif m == "Log.entryAdded":
                    e = p.get("entry", {})
                    if e.get("level") in ("error", "warning"):
                        log_events.append({"level": e.get("level"), "text": str(e.get("text", ""))[:500],
                                           "source": e.get("source")})
                elif m == "Network.loadingFailed":
                    net_failures.append({"kind": "loadingFailed",
                                         "url": p.get("requestId", "")[:80],
                                         "reason": p.get("errorText", "")})
                elif m == "Network.responseReceived":
                    r = p.get("response", {})
                    if r.get("status", 0) >= 400:
                        net_failures.append({"kind": f"HTTP {int(r.get('status'))}",
                                             "url": r.get("url", "")[:200],
                                             "reason": r.get("statusText", "")})
                elif m in ("Page.frameNavigated", "Page.loadEventFired", "Page.domContentEventFired",
                           "Page.frameCrashed"):
                    page_events.append(m)

        await pump(0.5)
        await send("Page.navigate", {"url": TARGET_URL})
        await pump(12)  # cold Next.js start observed at ~9s; allow full hydration

        async def eval_js(expr):
            i = await send("Runtime.evaluate",
                           {"expression": expr, "returnByValue": True, "awaitPromise": True})
            # collect the result while pumping telemetry
            end = time.time() + 20
            while time.time() < end:
                try:
                    raw = await asyncio.wait_for(ws.recv(), timeout=1)
                except asyncio.TimeoutError:
                    continue
                msg = json.loads(raw)
                if msg.get("id") == i:
                    return msg.get("result", {}).get("result", {}).get("value")
                m = msg.get("method", "")
                if m == "Runtime.consoleAPICalled" and msg.get("params", {}).get("type") in ("error", "warning"):
                    console_events.append({"type": msg["params"]["type"], "text": str(msg["params"])[:300]})
            return None

        # --- structural render check ---
        report["render"] = await eval_js("""
            (() => ({
              title: document.title,
              buttons: document.querySelectorAll('button').length,
              inputs: document.querySelectorAll('input,select,textarea').length,
              modals: document.querySelectorAll('[role=dialog],.modal').length,
              bodyChars: document.body.innerText.length,
              imgBroken: [...document.images].filter(i => i.complete && i.naturalWidth === 0).length,
              text: document.body.innerText.slice(0, 1200)
            }))()
        """)

        # --- interactive control inventory ---
        controls = await eval_js("""
            [...document.querySelectorAll('button')].map((b, i) => ({
              i, text: (b.innerText || b.title || b.getAttribute('aria-label') || '').trim().slice(0, 60),
              disabled: b.disabled
            })).filter(c => c.text)
        """) or []

        clicked = []
        skipped_destructive = []
        for c in controls:
            label = c["text"]
            if DESTRUCTIVE_RE.search(label):
                skipped_destructive.append(label)
                continue
            if c["disabled"]:
                clicked.append({"label": label, "result": "disabled (not clicked)"})
                continue
            res = await eval_js(f"""
                (() => {{
                  const b = [...document.querySelectorAll('button')]
                    .find(x => (x.innerText||'').trim().startsWith({json.dumps(label.splitlines()[0][:30])}));
                  if (!b) return 'not-found';
                  b.click();
                  return 'clicked';
                }})()
            """)
            clicked.append({"label": label, "result": res})
            await pump(1.2)

        report["controls_total"] = len(controls)
        report["controls_clicked"] = clicked
        report["skipped_destructive"] = skipped_destructive

        # --- input field exercise (valid + malformed + empty) ---
        report["input_tests"] = await eval_js("""
            (() => {
              const out = [];
              for (const el of document.querySelectorAll('input,textarea')) {
                const label = (el.placeholder || el.name || el.id || 'input').slice(0, 40);
                for (const val of ['qa-audit-probe', '', '<script>qa()</script>']) {
                  const setter = Object.getOwnPropertyDescriptor(
                    window.HTMLInputElement.prototype, 'value').set;
                  setter.call(el, val);
                  el.dispatchEvent(new Event('input', { bubbles: true }));
                  el.dispatchEvent(new Event('change', { bubbles: true }));
                }
                out.push(label + ': ok');
              }
              return out;
            })()
        """)

        await pump(3)
        report["console"] = console_events
        report["log"] = log_events
        report["network_failures"] = net_failures
        report["page_events"] = sorted(set(page_events))

    with open("logs/cdp_audit_report.json", "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(json.dumps(report, indent=2)[:6000])


asyncio.run(audit())
