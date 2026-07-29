#!/usr/bin/env python3
"""
Simple smoke test for the Relay backend.

Usage:
  python scripts/smoke_test.py --base-url http://localhost:4001 --token mytoken

Checks:
  - GET /health returns status: ok
  - GET /workflows returns 200 and JSON array
  - If workflows exist and token provided, POST /runs to create a run, then POST /runs/:id/cancel

Exits with code 0 on success, non-zero on failure.
"""
import argparse
import json
import sys
import time
from urllib import request, parse, error


def http_request(method, url, token=None, data=None, timeout=5):
    headers = {'Accept': 'application/json'}
    if token:
        headers['Authorization'] = f'Bearer {token}'
    data_bytes = None
    if data is not None:
        data_bytes = json.dumps(data).encode('utf-8')
        headers['Content-Type'] = 'application/json'
    req = request.Request(url, data=data_bytes, headers=headers, method=method)
    try:
        with request.urlopen(req, timeout=timeout) as resp:
            body = resp.read().decode('utf-8')
            content_type = resp.headers.get('Content-Type', '')
            if 'application/json' in content_type:
                return resp.status, json.loads(body)
            return resp.status, body
    except error.HTTPError as e:
        try:
            body = e.read().decode('utf-8')
            return e.code, json.loads(body)
        except Exception:
            return e.code, str(e)
    except Exception as e:
        return None, str(e)


def run_smoke(base_url, token=None):
    results = []

    # Health
    status, body = http_request('GET', f'{base_url}/health', token=token)
    results.append(('health', status, body))
    if status != 200 or not isinstance(body, dict) or body.get('status') != 'ok':
        return False, results

    # Workflows
    status, body = http_request('GET', f'{base_url}/workflows', token=token)
    results.append(('workflows_list', status, body))
    if status != 200 or not isinstance(body, list):
        return False, results

    # If we have a workflow and a token, exercise run creation + cancel
    if body and token:
        workflow = body[0]
        wf_id = workflow.get('_id') or workflow.get('id')
        if not wf_id:
            return False, results

        # create run
        status, body_run = http_request('POST', f'{base_url}/runs', token=token, data={'workflowId': wf_id, 'input': {}})
        results.append(('create_run', status, body_run))
        if status not in (200, 201) or not isinstance(body_run, dict):
            return False, results

        run_id = body_run.get('_id') or body_run.get('id')
        if not run_id:
            return False, results

        # cancel run
        time.sleep(0.25)
        status, body_cancel = http_request('POST', f'{base_url}/runs/{run_id}/cancel', token=token)
        results.append(('cancel_run', status, body_cancel))
        if status != 200:
            return False, results

    return True, results


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--base-url', default='http://localhost:4001')
    parser.add_argument('--token', help='Relay API token for protected endpoints')
    args = parser.parse_args()

    ok, results = run_smoke(args.base_url, token=args.token)
    for name, status, body in results:
        print(f'{name}: status={status} body={json.dumps(body) if not isinstance(body,str) else body}')

    if ok:
        print('\nSmoke test passed')
        sys.exit(0)
    else:
        print('\nSmoke test failed')
        sys.exit(2)


if __name__ == '__main__':
    main()
