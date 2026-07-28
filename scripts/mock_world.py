"""
Mock World server for Relay.

Simulates external side-effect systems: notifications, order/refund actions,
and a simple orders endpoint used by polling workflows. Every mutating call
must include an `Idempotency-Key` header; the ledger guarantees the same key
is only ever applied once, which is the proof used by scripts/duplication_check.py.

Run with:  python scripts/mock_world.py
Listens on http://localhost:5001 by default (override with PORT env var).
"""

import json
import os
import random
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlparse

PORT = int(os.environ.get("PORT", "5001"))

# ledger[idempotency_key] = the recorded result of the first time we saw that key
LEDGER = {}
ORDERS = {}
FAIL_INJECTION_COUNTER = {"count": 0}


def get_order(order_id):
    if order_id not in ORDERS:
        # Newly seen orders start as "processing" and "ship" after a couple of polls
        ORDERS[order_id] = {"orderId": order_id, "status": "processing", "polls": 0}
    order = ORDERS[order_id]
    order["polls"] += 1
    if order["polls"] >= 2:
        order["status"] = "shipped"
    return order


def apply_idempotent(key, compute_fn):
    """Return the ledger entry for `key`, computing it only once."""
    if key in LEDGER:
        LEDGER[key]["replayed"] = True
        return LEDGER[key]["result"], True
    result = compute_fn()
    LEDGER[key] = {"result": result, "replayed": False, "recordedAt": time.time()}
    return result, False


def maybe_inject_failure():
    """Occasionally simulate a transient failure so retry logic can be exercised.

    Set MOCK_WORLD_FAIL_RATE (0..1) to control probability. Default 0 (disabled)
    so normal runs are deterministic; tests can enable it explicitly.
    """
    fail_rate = float(os.environ.get("MOCK_WORLD_FAIL_RATE", "0"))
    return fail_rate > 0 and random.random() < fail_rate


class Handler(BaseHTTPRequestHandler):
    def _send_json(self, status, payload):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self):
        length = int(self.headers.get("Content-Length", 0))
        if length == 0:
            return {}
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except json.JSONDecodeError:
            return {}

    def log_message(self, fmt, *args):
        print("[mock_world]", fmt % args)

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/health":
            self._send_json(200, {"status": "ok"})
            return
        if parsed.path.startswith("/orders/"):
            order_id = parsed.path.rsplit("/", 1)[-1]
            order = get_order(order_id)
            self._send_json(200, order)
            return
        if parsed.path == "/ledger":
            self._send_json(200, LEDGER)
            return
        self._send_json(404, {"error": "not_found"})

    def do_POST(self):
        parsed = urlparse(self.path)
        idempotency_key = self.headers.get("Idempotency-Key")
        body = self._read_json_body()

        if maybe_inject_failure():
            self._send_json(503, {"error": "transient_failure_injected"})
            return

        if parsed.path == "/notify":
            if not idempotency_key:
                self._send_json(400, {"error": "Idempotency-Key header required"})
                return

            def compute():
                return {"delivered": True, "channel": body.get("channel"), "to": body.get("to")}

            result, replayed = apply_idempotent(idempotency_key, compute)
            self._send_json(200, {**result, "replayed": replayed})
            return

        if parsed.path == "/order-action":
            if not idempotency_key:
                self._send_json(400, {"error": "Idempotency-Key header required"})
                return

            def compute():
                order_id = body.get("orderId")
                action = body.get("action")
                order = get_order(order_id)
                if action == "refund":
                    order["status"] = "refunded"
                    order["refundedAmount"] = body.get("amount")
                return {"status": order["status"], "action": action, "orderId": order_id}

            result, replayed = apply_idempotent(idempotency_key, compute)
            self._send_json(200, {**result, "replayed": replayed})
            return

        self._send_json(404, {"error": "not_found"})


def main():
    server = HTTPServer(("0.0.0.0", PORT), Handler)
    print(f"Mock World listening on http://localhost:{PORT}")
    server.serve_forever()


if __name__ == "__main__":
    main()
