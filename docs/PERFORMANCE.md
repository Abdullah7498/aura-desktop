# Fedora performance capture

These scripts collect measurements; they do not claim a performance result. Run them in a logged-in Fedora 45 GNOME Shell 51.1 Wayland session with Aura installed. Do not compare runs with different displays, workloads, shell processes, services, or open applications.

The script reads `/proc` for all current-user `gnome-shell` processes. It records RSS, proportional set size (PSS), private memory, and process CPU as percent of one logical core. PSS is the preferred additional-memory comparison because it apportions shared pages. Close applications, wait for the desktop to settle, use the same sample duration/repeats, and repeat the baseline and Aura samples at least three times.

## Baseline and Aura Lite

```sh
mkdir -p "$HOME/aura-benchmarks"
gnome-extensions disable aura-desktop@auradesktop.local
sleep 20
python3 scripts/benchmark.py sample --label baseline-disabled --seconds 5 --repeats 12 --output "$HOME/aura-benchmarks/baseline.json"
```

Enable Aura and select **Lite** in Performance. Wait 20 seconds, then capture and compare:

```sh
gnome-extensions enable aura-desktop@auradesktop.local
# Select Lite in Aura Studio, then wait for the desktop to settle.
sleep 20
python3 scripts/benchmark.py sample --label aura-lite --seconds 5 --repeats 12 --output "$HOME/aura-benchmarks/aura-lite.json"
python3 scripts/benchmark.py compare "$HOME/aura-benchmarks/baseline.json" "$HOME/aura-benchmarks/aura-lite.json"
```

The comparison is a simple median delta. It is not a controlled scientific benchmark; repeat both captures and keep the raw JSON records.

## Module overhead and enable/disable cycles

The following commands modify the active desktop. `--apply` is required deliberately. Module captures compare that module off and on while the extension is enabled, then restore its original GSettings value.

```sh
python3 scripts/benchmark.py module dock --apply --output "$HOME/aura-benchmarks/dock.json"
python3 scripts/benchmark.py module widgets --apply --output "$HOME/aura-benchmarks/widgets.json"
python3 scripts/benchmark.py cycles --apply --count 10 --settle 15 --seconds 5 --output "$HOME/aura-benchmarks/cycles.json"
```

Repeat for each module relevant to the acceptance build. The cycle script restores the extension's initial enabled/disabled state even after an error.

## Animation sample

With Morph enabled and GNOME animations enabled:

```sh
python3 scripts/benchmark.py animation --apply --count 14 --settle 1 --seconds 1 --output "$HOME/aura-benchmarks/morph-cpu.json"
```

This captures Shell CPU over an interval that begins immediately after each preset change. The short transition may occupy only part of the interval. It does not measure frame time, GPU load, or perceived smoothness. Visually compare repeated preset changes at the same display resolution and refresh rate, then repeat with GNOME reduced motion enabled. Do not report the CPU proxy as an animation frame-rate result.
