"""
Mock World server for Relay.

Simulates external side-effect systems: notifications, order/refund actions,
and a simple orders endpoint used by polling workflows. Every mutating call
must include an `Idempotency-Key` header; the ledger guarantees the same key
is only ever applied once, which is the proof used by scripts/duplication_check.py.
"""

import argparse
import json
import os
import random
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

DEFAULT_PORT = 5001

SEED_ORDERS = {
    "ord_2001": {"orderId": "ord_2001", "status": "processing", "amountUsd": 89.0, "customerEmail": "maya@example.com"},
    "ord_2002": {"orderId": "ord_2002", "status": "delivered", "amountUsd": 45.5, "customerEmail": "arjun@example.com"},
    "ord_2003": {"orderId": "ord_2003", "status": "processing", "amountUsd": 210.0, "customerEmail": "lena@example.com"},
}

LOCK = threading.Lock()
STATE = {}


def reset_state():
    with LOCK:
        STATE["orders"] = json.loads(json.dumps(SEED_ORDERS))
        STATE["ledger"] = []
        STATE["idempotency"] = {}
        STATE["seq"] = 0
        STATE["config"] = {"mode": "ok", "fail_rate": 0.0, "latency_ms": 0}


reset_state()


def get_order(order_id):
    with LOCK:
        if order_id not in STATE["orders"]:
            STATE["orders"][order_id] = {"orderId": order_id, "status": "processing", "polls": 0}
        order = STATE["orders"][order_id]
        order["polls"] = int(order.get("polls", 0)) + 1
        if int(order.get("polls", 0)) >= 2:
            order["status"] = "shipped"
        return json.loads(json.dumps(order))


def apply_idempotent(key, compute_fn):
    if key in STATE.get("idempotency", {}):
        entry = STATE["idempotency"][key]
        entry["replayed"] = True
        return entry["result"], True
    result = compute_fn()
    STATE["idempotency"][key] = {"result": result, "replayed": False, "recordedAt": time.time()}
    return result, False


class Handler(BaseHTTPRequestHandler):
    server_version = "MockWorld/1.0"

    def log_message(self, fmt, *args):
        print(f"[mock_world] {self.address_string()} {fmt % args}")

    def _send_json(self, status, payload, headers=None):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def _error(self, status, message):
        self._send_json(status, {"error": {"message": message}})

    def _read_json_body(self):
        length = int(self.headers.get("Content-Length", 0))
        if length == 0:
            return {}
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except json.JSONDecodeError:
            return {}

    def _inject_failure(self):
        with LOCK:
            cfg = dict(STATE["config"])
        if cfg.get("latency_ms"):
            time.sleep(cfg["latency_ms"] / 1000)
        if cfg.get("mode") == "down":
            self._error(503, "Mock world is down (injected)")
            return True
        fail_rate = float(cfg.get("fail_rate", 0) or 0)
        if fail_rate and random.random() < fail_rate:
            self._error(500, "Internal error (injected)")
            return True
        return False

    def _record(self, action, payload, idem_key, replayed, status):
        with LOCK:
            STATE["seq"] += 1
            entry = {
                "seq": STATE["seq"],
                "action": action,
                "payload": payload,
                "idempotency_key": idem_key,
                "replayed": replayed,
                "status": status,
            }
            STATE["ledger"].append(entry)

    def _side_effect(self, action, payload, compute_fn):
        idempotency_key = self.headers.get("Idempotency-Key")
        if idempotency_key:
            with LOCK:
                stored = STATE["idempotency"].get(idempotency_key)
            if stored is not None:
                self._record(action, payload, idempotency_key, replayed=True, status=stored["result"].get("status", 200))
                return self._send_json(200, {**stored["result"], "replayed": True}, headers={"x-mockworld-replayed": "true"})
        result, replayed = apply_idempotent(idempotency_key or f"{action}:{time.time()}", compute_fn)
        self._record(action, payload, idempotency_key, replayed=replayed, status=result.get("status", 200))
        self._send_json(200, {**result, "replayed": replayed})

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/health":
            return self._send_json(200, {"status": "ok"})
        if parsed.path == "/admin/config":
            with LOCK:
                return self._send_json(200, dict(STATE["config"]))
        if parsed.path == "/admin/ledger":
            with LOCK:
                entries = list(STATE["ledger"])
            return self._send_json(200, {"entries": entries, "count": len(entries)})
        if parsed.path == "/ledger":
            with LOCK:
                entries = list(STATE["ledger"])
            return self._send_json(200, {"entries": entries, "count": len(entries)})
        if parsed.path.startswith("/orders/"):
            order_id = parsed.path.rsplit("/", 1)[-1]
            order = get_order(order_id)
            return self._send_json(200, order)
        self._error(404, "not_found")

    def do_POST(self):
        parsed = urlparse(self.path)
        body = self._read_json_body()

        if parsed.path == "/admin/reset":
            reset_state()
            return self._send_json(200, {"status": "reset"})
        if parsed.path == "/admin/config":
            with LOCK:
                for key in ("mode", "fail_rate", "latency_ms"):
                    if key in body:
                        STATE["config"][key] = body[key]
                return self._send_json(200, dict(STATE["config"]))

        if self._inject_failure():
            return

        if parsed.path == "/notify":
            def compute():
                return {"delivered": True, "channel": body.get("channel"), "to": body.get("to"), "status": "sent"}
            return self._side_effect("notify", body, compute)

        if parsed.path == "/order-action":
            def compute():
                order_id = body.get("orderId")
                action = body.get("action")
                order = get_order(order_id)
                if action == "refund":
                    order["status"] = "refunded"
                    order["refundedAmount"] = body.get("amount")
                return {"status": order["status"], "action": action, "orderId": order_id}
            return self._side_effect("order-action", body, compute)

        self._error(404, "not_found")


def main():
    parser = argparse.ArgumentParser(description="Mock world for Relay workflows")
    parser.add_argument("--port", type=int, default=int(os.environ.get("PORT", DEFAULT_PORT)))
    args = parser.parse_args()
    server = ThreadingHTTPServer(("0.0.0.0", args.port), Handler)
    print(f"Mock World listening on http://localhost:{args.port}")
    server.serve_forever()


if __name__ == "__main__":
    main()
