"""Apply the reviewed NBA/NFL integration to an updated doom-score checkout."""
from pathlib import Path
import argparse
import hashlib
import json
import shutil
from datetime import datetime, timezone

HERE = Path(__file__).resolve().parent


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def apply(target, check=False):
    target = Path(target).expanduser().resolve()
    if not (target / 'web/package.json').is_file():
        raise ValueError('This checkout has no web/package.json. Pull the current main branch first.')
    if not (target / 'ADAM-DATA/exports/doom_scores_all_leagues.csv').is_file():
        raise ValueError('The existing ADAM-DATA/exports files are required.')
    manifest = json.loads((HERE / 'manifest.json').read_text())
    changes = []
    # Check every destination before making any change.
    for item in manifest['files']:
        rel = Path(item['path'])
        if rel.is_absolute() or '..' in rel.parts:
            raise ValueError(f'Unsafe manifest path: {rel}')
        source = (HERE / 'payload' / rel).resolve()
        dest = (target / rel).resolve()
        if not source.is_relative_to(HERE / 'payload') or not dest.is_relative_to(target):
            raise ValueError(f'Path escapes its root: {rel}')
        if digest(source) != item['sha256']:
            raise ValueError(f'Package checksum mismatch: {rel}')
        existing = digest(dest) if dest.is_file() else None
        if existing == item['sha256']:
            continue
        if existing != item['base_sha256']:
            raise ValueError(f'Existing file differs from the reviewed version: {rel}. No files changed; review web-integration.patch or merge manually.')
        if dest.exists() and not dest.is_file():
            raise ValueError(f'Destination is not a file: {rel}')
        changes.append((rel, source, dest))
    result = {'repository': str(target), 'files_to_update': len(changes), 'check_only': check}
    if changes and not check:
        stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
        backup = target / '.doom-nba-nfl-backup' / stamp
        for rel, source, dest in changes:
            if dest.is_file():
                saved = backup / rel
                saved.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(dest, saved)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(source, dest)
        backup.mkdir(parents=True, exist_ok=True)
        (backup / 'applied_manifest.json').write_text(json.dumps(manifest, indent=2))
        result['backup'] = str(backup)
    print(json.dumps(result, indent=2))
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repository', help='Path to an updated doom-score checkout')
    parser.add_argument('--check', action='store_true', help='Check compatibility without writing files')
    args = parser.parse_args()
    try:
        apply(args.repository, args.check)
    except (ValueError, OSError) as exc:
        parser.exit(1, f'{exc}\n')
