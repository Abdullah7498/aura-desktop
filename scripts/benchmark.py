#!/usr/bin/env python3
"""Repeatable, user-session Aura measurements. This script never claims its own results."""
from __future__ import annotations
import argparse
import json
import os
import pathlib
import platform
import statistics
import shutil
import subprocess
import sys
import time
from datetime import datetime, timezone

UUID = 'aura-desktop@auradesktop.local'
SCHEMA = 'org.gnome.shell.extensions.aura-desktop'
MODULE_KEYS = {
    'dock': 'dock-enabled', 'panel': 'panel-enabled', 'island': 'island-enabled',
    'control-center': 'control-center-enabled', 'command': 'command-enabled',
    'widgets': 'widgets-enabled', 'snap': 'snap-enabled', 'spaces': 'spaces-enabled',
    'canvas': 'canvas-enabled', 'context': 'context-enabled', 'focus': 'focus-enabled',
    'edge': 'edge-enabled', 'flow': 'flow-enabled', 'morph': 'morph-enabled', 'safe': 'safe-enabled',
}

def command(args, *, check=True):
    return subprocess.run(args, text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=check)

def shell_pids():
    pids = []
    for entry in pathlib.Path('/proc').iterdir():
        if not entry.name.isdigit():
            continue
        try:
            if (entry / 'comm').read_text().strip() == 'gnome-shell' and entry.stat().st_uid == os.getuid():
                pids.append(int(entry.name))
        except (OSError, ValueError):
            pass
    if not pids:
        raise RuntimeError('No GNOME Shell process owned by the current user was found')
    return sorted(pids)

def process_metrics(pids):
    ticks = 0
    rss_kib = pss_kib = private_kib = 0
    for pid in pids:
        root = pathlib.Path('/proc') / str(pid)
        raw = (root / 'stat').read_text()
        fields = raw[raw.rfind(')') + 2:].split()  # starts at proc stat field 3
        ticks += int(fields[11]) + int(fields[12])  # utime + stime, fields 14 and 15
        values = {}
        for line in (root / 'smaps_rollup').read_text().splitlines():
            parts = line.split()
            if len(parts) >= 2 and parts[0].rstrip(':') in {'Rss', 'Pss', 'Private_Clean', 'Private_Dirty'}:
                values[parts[0].rstrip(':')] = int(parts[1])
        rss_kib += values.get('Rss', 0)
        pss_kib += values.get('Pss', 0)
        private_kib += values.get('Private_Clean', 0) + values.get('Private_Dirty', 0)
    return {'pids': pids, 'cpu_ticks': ticks, 'rss_kib': rss_kib, 'pss_kib': pss_kib, 'private_kib': private_kib}

def sample(seconds, repeats):
    samples = []
    ticks_per_second = os.sysconf('SC_CLK_TCK')
    for _ in range(repeats):
        before_pids = shell_pids()
        before = process_metrics(before_pids)
        start = time.monotonic()
        time.sleep(seconds)
        elapsed = time.monotonic() - start
        after_pids = shell_pids()
        after = process_metrics(after_pids)
        cpu = None
        if before_pids == after_pids:
            cpu = max(0, after['cpu_ticks'] - before['cpu_ticks']) / ticks_per_second / elapsed * 100
        samples.append({
            'rss_mib': round(after['rss_kib'] / 1024, 2),
            'pss_mib': round(after['pss_kib'] / 1024, 2),
            'private_mib': round(after['private_kib'] / 1024, 2),
            'shell_cpu_percent_one_core': None if cpu is None else round(cpu, 3),
            'pids': after_pids,
        })
    return samples

def median(samples, key):
    values = [sample[key] for sample in samples if sample[key] is not None]
    return round(statistics.median(values), 3) if values else None

def environment():
    def version(args):
        try: return command(args, check=False).stdout.strip().splitlines()[0]
        except (OSError, IndexError): return None
    state = None
    if shutil.which('gnome-extensions'):
        try: state = extension_state()
        except RuntimeError: pass
    return {
        'captured_at': datetime.now(timezone.utc).isoformat(),
        'kernel': platform.release(), 'fedora_release': pathlib.Path('/etc/fedora-release').read_text().strip()
            if pathlib.Path('/etc/fedora-release').exists() else None,
        'session_type': os.environ.get('XDG_SESSION_TYPE'),
        'gnome_shell': version(['gnome-shell', '--version']), 'gjs': version(['gjs', '--version']),
        'extension_uuid': UUID, 'aura_extension_state': state,
    }

def save_record(path, record):
    target = pathlib.Path(path).expanduser()
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(record, indent=2) + '\n')
    print(f"Wrote {target}")
    summary = record.get('summary', {})
    if summary:
        print(json.dumps(summary, indent=2))

def extension_state():
    result = command(['gnome-extensions', 'info', UUID], check=False)
    if result.returncode:
        raise RuntimeError('Aura extension is not installed or gnome-extensions failed')
    return 'ENABLED' if 'State: ENABLED' in result.stdout else 'DISABLED'

def require_apply(args):
    if not args.apply:
        raise RuntimeError('This command changes the live GNOME session; pass --apply to authorize it')

def extension_action(action):
    result = command(['gnome-extensions', action, UUID], check=False)
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or f'gnome-extensions {action} failed')

def schema_dir():
    data = pathlib.Path(os.environ.get('XDG_DATA_HOME', pathlib.Path.home() / '.local/share'))
    path = data / 'gnome-shell/extensions' / UUID / 'schemas'
    if not (path / 'gschemas.compiled').exists():
        raise RuntimeError(f'Compiled Aura schema missing at {path}; install the extension first')
    return str(path)

def gsettings_get(key):
    return command(['gsettings', '--schemadir', schema_dir(), 'get', SCHEMA, key]).stdout.strip()

def gsettings_set(key, value):
    command(['gsettings', '--schemadir', schema_dir(), 'set', SCHEMA, key, value])

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='action', required=True)
    p = sub.add_parser('sample', help='Capture current memory and idle CPU; does not change settings')
    p.add_argument('--label', required=True, help='For example baseline-disabled or aura-lite')
    p.add_argument('--seconds', type=float, default=5)
    p.add_argument('--repeats', type=int, default=6)
    p.add_argument('--output', required=True)
    p = sub.add_parser('compare', help='Compare two sample JSON files')
    p.add_argument('baseline'); p.add_argument('aura')
    p = sub.add_parser('cycles', help='Measure full extension enable/disable cycles')
    p.add_argument('--apply', action='store_true'); p.add_argument('--count', type=int, default=5)
    p.add_argument('--settle', type=float, default=10); p.add_argument('--seconds', type=float, default=3)
    p.add_argument('--output', required=True)
    p = sub.add_parser('module', help='Compare one module enabled and disabled while the extension runs')
    p.add_argument('module', choices=MODULE_KEYS); p.add_argument('--apply', action='store_true')
    p.add_argument('--settle', type=float, default=8); p.add_argument('--seconds', type=float, default=5)
    p.add_argument('--repeats', type=int, default=4); p.add_argument('--output', required=True)
    p = sub.add_parser('animation', help='Measure transition-period Shell CPU; not a frame-rate test')
    p.add_argument('--apply', action='store_true'); p.add_argument('--count', type=int, default=8)
    p.add_argument('--settle', type=float, default=1); p.add_argument('--seconds', type=float, default=1)
    p.add_argument('--output', required=True)
    p = sub.add_parser('profiles', help='Compare Lite, Balanced and Ultra in one session')
    p.add_argument('--apply', action='store_true'); p.add_argument('--settle', type=float, default=20)
    p.add_argument('--seconds', type=float, default=5); p.add_argument('--repeats', type=int, default=8)
    p.add_argument('--order', default='lite,balanced,ultra', help='Comma-separated order of all three profiles')
    p.add_argument('--output', required=True)
    p = sub.add_parser('scenario', help='Manually capture idle, active and recovered phases')
    p.add_argument('kind', choices=['studio', 'dock', 'island', 'command'])
    p.add_argument('--seconds', type=float, default=5); p.add_argument('--repeats', type=int, default=6)
    p.add_argument('--output', required=True)
    args = parser.parse_args()
    if args.action == 'sample':
        if args.seconds < 1 or not 1 <= args.repeats <= 100: parser.error('seconds >= 1 and repeats 1..100 are required')
        rows = sample(args.seconds, args.repeats)
        save_record(args.output, {**environment(), 'label': args.label, 'seconds_per_sample': args.seconds,
            'samples': rows, 'summary': {key: median(rows, key) for key in ('rss_mib','pss_mib','private_mib','shell_cpu_percent_one_core')}})
    elif args.action == 'compare':
        left, right = json.loads(pathlib.Path(args.baseline).read_text()), json.loads(pathlib.Path(args.aura).read_text())
        if 'summary' not in left or 'summary' not in right: parser.error('Both inputs must be sample records')
        summary = {key: None if left['summary'].get(key) is None or right['summary'].get(key) is None else
            round(right['summary'][key] - left['summary'][key], 3) for key in left['summary']}
        print(json.dumps({'baseline': left['label'], 'aura': right['label'], 'delta_aura_minus_baseline': summary,
            'warning': 'Compare under the same session, display setup, applications, and idle conditions.'}, indent=2))
    elif args.action == 'cycles':
        require_apply(args)
        if not 1 <= args.count <= 50 or args.settle < 1 or args.seconds < 1:
            parser.error('count must be 1..50 and settle/seconds >= 1')
        original = extension_state(); rows = []
        try:
            if original != 'ENABLED': extension_action('enable'); time.sleep(args.settle)
            for index in range(1, args.count + 1):
                extension_action('disable'); time.sleep(args.settle)
                disabled = sample(args.seconds, 1)[0]
                extension_action('enable'); time.sleep(args.settle)
                enabled = sample(args.seconds, 1)[0]
                rows.append({'cycle': index, 'disabled': disabled, 'enabled': enabled})
        finally:
            extension_action('enable' if original == 'ENABLED' else 'disable')
        save_record(args.output, {**environment(), 'label': 'enable-disable-cycles', 'cycles': rows})
    elif args.action == 'module':
        require_apply(args)
        if args.settle < 1 or args.seconds < 1 or not 1 <= args.repeats <= 100:
            parser.error('settle/seconds >= 1 and repeats 1..100 are required')
        if extension_state() != 'ENABLED': raise RuntimeError('Enable Aura Desktop before measuring an individual module')
        key = MODULE_KEYS[args.module]; original = gsettings_get(key); rows = {}
        try:
            for label, value in [('disabled', 'false'), ('enabled', 'true')]:
                gsettings_set(key, value); time.sleep(args.settle)
                rows[label] = sample(args.seconds, args.repeats)
        finally:
            gsettings_set(key, original)
        save_record(args.output, {**environment(), 'label': f'module-{args.module}', 'module': args.module,
            'setting': key, 'original_value': original, 'samples': rows,
            'summary': {state: {metric: median(samples, metric) for metric in ('rss_mib','pss_mib','private_mib','shell_cpu_percent_one_core')}
                for state, samples in rows.items()}})
    elif args.action == 'animation':
        require_apply(args)
        if not 1 <= args.count <= 100 or args.settle < 0 or args.seconds < 1:
            parser.error('count must be 1..100, settle >= 0, and seconds >= 1')
        if extension_state() != 'ENABLED': raise RuntimeError('Enable Aura Desktop before measuring transitions')
        key = 'theme-preset'; original_raw = gsettings_get(key)
        original = original_raw[1:-1] if original_raw.startswith("'") and original_raw.endswith("'") else original_raw
        themes = ['signature','glass','mono','frost','developer','zen','fluent']; sequence = []
        try:
            for index in range(args.count):
                value = themes[(themes.index(original) + index + 1) % len(themes)]
                time.sleep(args.settle)
                gsettings_set(key, "'" + value + "'")
                row = sample(args.seconds, 1)[0]; row['theme'] = value; sequence.append(row)
        finally:
            gsettings_set(key, original_raw)
        save_record(args.output, {**environment(), 'label': 'theme-transition-cpu-proxy', 'samples': sequence,
            'summary': {'median_transition_window_cpu_percent_one_core': median(sequence, 'shell_cpu_percent_one_core')},
            'measurement_limit': 'This measures Shell CPU during transition windows, not rendered frame rate, frame pacing, GPU load, or perceived smoothness.'})
    elif args.action == 'profiles':
        require_apply(args)
        if args.settle < 1 or args.seconds < 1 or not 1 <= args.repeats <= 100:
            parser.error('settle/seconds >= 1 and repeats 1..100 are required')
        order = args.order.split(',')
        if sorted(order) != ['balanced', 'lite', 'ultra']:
            parser.error('order must contain lite, balanced and ultra exactly once')
        if extension_state() != 'ENABLED': raise RuntimeError('Enable Aura before comparing profiles')
        key = 'performance-profile'; original = gsettings_get(key); rows = {}; settings_by_profile = {}
        try:
            for profile in order:
                gsettings_set(key, "'" + profile + "'")
                time.sleep(args.settle)
                settings_by_profile[profile] = {name: gsettings_get(name) for name in (
                    'performance-profile', 'performance-animation-duration', 'performance-shadow-mode',
                    'adaptive-accent', 'dock-magnify', 'widgets-enabled', 'island-enabled')}
                rows[profile] = sample(args.seconds, args.repeats)
        finally:
            gsettings_set(key, original)
        save_record(args.output, {**environment(), 'label': 'performance-profiles',
            'order': order, 'original_value': original, 'effective_settings': settings_by_profile, 'samples': rows,
            'summary': {profile: {metric: median(samples, metric) for metric in
                ('rss_mib', 'pss_mib', 'private_mib', 'shell_cpu_percent_one_core')}
                for profile, samples in rows.items()},
            'measurement_limit': 'Profiles change effects and may retain user overrides; inspect settings and repeat in reverse order.'})
    elif args.action == 'scenario':
        if args.seconds < 1 or not 1 <= args.repeats <= 100:
            parser.error('seconds >= 1 and repeats 1..100 are required')
        if extension_state() != 'ENABLED': raise RuntimeError('Enable Aura before capturing interaction scenarios')
        prompts = {
            'studio': ['Close Aura Studio and settle', 'Open Aura Studio and settle', 'Close Aura Studio and settle again'],
            'dock': ['Leave Dock idle and settle', 'Interact with Dock during capture', 'Stop interaction and settle'],
            'island': ['Leave Island idle and settle', 'Interact with Island during capture', 'Stop interaction and settle'],
            'command': ['Leave Command idle and settle', 'Use Command during capture', 'Close Command and settle'],
        }
        rows = {}
        for phase, prompt in zip(['idle', 'active', 'recovered'], prompts[args.kind]):
            input(f'{prompt}; press Enter to begin {phase} capture... ')
            rows[phase] = sample(args.seconds, args.repeats)
        save_record(args.output, {**environment(), 'label': f'{args.kind}-manual-scenario',
            'samples': rows, 'summary': {phase: {metric: median(samples, metric) for metric in
                ('rss_mib', 'pss_mib', 'private_mib', 'shell_cpu_percent_one_core')}
                for phase, samples in rows.items()},
            'measurement_limit': 'Human-triggered phases include input timing and workload variability; they are not frame-time measurements.'})

if __name__ == '__main__':
    try: main()
    except (OSError, subprocess.CalledProcessError, RuntimeError, ValueError) as error:
        print(f'benchmark.py: {error}', file=sys.stderr); sys.exit(2)
