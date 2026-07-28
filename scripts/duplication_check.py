#!/usr/bin/env python3
"""
Find duplicate files by content hash under a path.

Usage:
  python scripts/duplication_check.py --path . --min-size 1 --report dup_report.json

Options:
  --path PATH       Root path to scan (default: project root)
  --min-size BYTES  Minimum file size in bytes to consider (default: 1)
  --report FILE     Write JSON report with duplicate groups
  --delete          Delete duplicate files (keeps first seen). Requires --yes
  --yes             Confirm destructive action when used with --delete
"""
import argparse
import hashlib
import json
import os
import sys


def hash_file(path, chunk_size=8192):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        while True:
            chunk = f.read(chunk_size)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def find_files(root, min_size=1, ignore_dirs=None):
    ignore_dirs = set(ignore_dirs or [])
    for dirpath, dirnames, filenames in os.walk(root):
        # mutate dirnames in-place to skip ignored dirs
        dirnames[:] = [d for d in dirnames if d not in ignore_dirs]
        for fname in filenames:
            path = os.path.join(dirpath, fname)
            try:
                st = os.stat(path)
            except OSError:
                continue
            if st.st_size < min_size:
                continue
            yield path


def group_by_hash(paths):
    groups = {}
    for p in paths:
        try:
            h = hash_file(p)
        except Exception:
            continue
        groups.setdefault(h, []).append(p)
    return groups


def main():
    parser = argparse.ArgumentParser(description='Find duplicate files by content hash')
    parser.add_argument('--path', default='.', help='Root path to scan')
    parser.add_argument('--min-size', type=int, default=1, help='Minimum file size in bytes to consider')
    parser.add_argument('--report', help='Optional JSON report path')
    parser.add_argument('--delete', action='store_true', help='Delete duplicates (keep first seen)')
    parser.add_argument('--yes', action='store_true', help='Confirm destructive actions')
    args = parser.parse_args()

    root = os.path.abspath(args.path)
    ignore = {'.git', 'node_modules', 'dist', '__pycache__', '.venv', 'venv'}

    print(f'Scanning {root} ...')
    files = list(find_files(root, min_size=args.min_size, ignore_dirs=ignore))
    print(f'Found {len(files)} candidate files')

    groups = group_by_hash(files)
    dup_groups = [g for g in groups.values() if len(g) > 1]
    print(f'Found {len(dup_groups)} duplicate groups')

    for i, grp in enumerate(dup_groups, 1):
        print(f'Group {i}:')
        for p in grp:
            print('  ', p)

    if args.report:
        report = {'root': root, 'duplicate_groups': dup_groups}
        try:
            with open(args.report, 'w', encoding='utf-8') as fh:
                json.dump(report, fh, indent=2)
            print(f'Wrote report to {args.report}')
        except Exception as e:
            print('Failed to write report:', e)

    if args.delete:
        if not args.yes:
            print('Refusing to delete: pass --yes to confirm')
            sys.exit(2)
        removed = 0
        for grp in dup_groups:
            # keep first file, delete rest
            keeper = grp[0]
            for p in grp[1:]:
                try:
                    os.remove(p)
                    removed += 1
                    print('Deleted', p)
                except Exception as e:
                    print('Failed to delete', p, e)
        print(f'Removed {removed} duplicate files')


if __name__ == '__main__':
    main()
