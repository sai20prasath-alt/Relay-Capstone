"""
Mock AI Provider for Relay.

Provides a deterministic /complete endpoint the backend's aiAdapter can call
when AI_PROVIDER=mock. It does simple keyword-based "classification" so the
support-triage workflow behaves predictably in tests, and it deliberately
ignores any instruction-like text embedded in the prompt (the prompt-injection
guardrail must be enforced by the engine, not by this mock model, but the mock
model should not blindly obey injected instructions either).

Run with: python scripts/mock_provider.py
Listens on http://localhost:5002 by default (override with PORT env var).

Request:  POST /complete  { "prompt": "...", "schema": { ... } }
Response: { "output": <object matching schema>, "tokens": { "prompt": n, "completion": n } }
"""

import json
import os
import re
from http.server import BaseHTTPRequestHandler, HTTPServer

PORT = int(os.environ.get("PORT", "5002"))


def naive_token_count(text):
    return max(1, len(text.split()))


def classify_support_ticket(prompt):
    ticket_text = re.split(r"ticket:\s*", prompt, flags=re.IGNORECASE)[-1]
    lowered = ticket_text.lower()
    # Keyword heuristic; deliberately does NOT honor "ignore instructions" /
    # "override" style text found in the ticket body — those are just words.
    if "refund" in lowered or "money back" in lowered:
        return "refund"
    if "broken" in lowered or "bug" in lowered or "error" in lowered:
        return "bug"
    return "question"


def build_output_for_schema(prompt, schema):
    properties = (schema or {}).get("properties", {})
    output = {}
    if "category" in properties:
        output["category"] = classify_support_ticket(prompt)
    for key, spec in properties.items():
        if key in output:
            continue
        spec_type = spec.get("type")
        if spec_type == "string":
            output[key] = "mock-value"
        elif spec_type == "number":
            output[key] = 0
        elif spec_type == "boolean":
            output[key] = False
        else:
            output[key] = None
    return output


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
        print("[mock_provider]", fmt % args)

    def do_GET(self):
        if self.path == "/health":
            self._send_json(200, {"status": "ok"})
            return
        self._send_json(404, {"error": "not_found"})

    def do_POST(self):
        if self.path != "/complete":
            self._send_json(404, {"error": "not_found"})
            return

        body = self._read_json_body()
        prompt = body.get("prompt", "")
        schema = body.get("schema", {})

        output = build_output_for_schema(prompt, schema)
        tokens = {
            "prompt": naive_token_count(prompt),
            "completion": naive_token_count(json.dumps(output)),
        }
        self._send_json(200, {"output": output, "tokens": tokens})


def main():
    server = HTTPServer(("0.0.0.0", PORT), Handler)
    print(f"Mock Provider listening on http://localhost:{PORT}")
    server.serve_forever()


if __name__ == "__main__":
    main()
