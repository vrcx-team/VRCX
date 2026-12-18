# Frontend benchmark

Measures how long VRCX's own UI takes to open pages and dialogs, inside a real, logged-in VRCX.
It is meant for comparing two frontend builds, for example `master` and a pull request, with the
same account, the same data and the same machine.

It drives the app the way a user would (route changes, opening user, group and world dialogs) and
records timings. It changes no settings or data. Opening a dialog sends the same VRChat API requests
a user's click would, so keep `--count` and `--rounds` modest.

## What it measures

| Metric           | Meaning                                                                               |
| ---------------- | ------------------------------------------------------------------------------------- |
| `blockedMs`      | Main-thread long tasks (over 50 ms) during the action: time the UI could not respond. |
| `worstFrameMs`   | Longest gap between two rendered frames: the worst visible freeze.                    |
| `nameVisibleMs`  | Dialogs: from the open call until the entity's name is shown in the dialog.           |
| `loadedMs`       | Dialogs: until the dialog's `loading` flag is cleared for that entity.                |
| `requestsDoneMs` | Dialogs: until the last VRChat API request started by the action finishes.            |
| `requests`       | Number of VRChat API requests the action made.                                        |

Pages are entered from Settings each time. The first page in `--pages` is labelled
`(first visit)` because it also pays one-time setup after each reload. Every round reloads the
app, so each round's dialogs open with empty in-memory caches.

## Setup

1. Build each frontend you want to compare into its own folder (Node and `npm ci` as usual):

   ```sh
   git switch master            && npx vite build src --outDir ../build/bench-master
   git switch my-branch         && npx vite build src --outDir ../build/bench-branch
   ```

   `--outDir` is relative to `src`, so these land in `build/`.

2. Start VRCX with its DevTools port open and its UI loaded from `http://localhost:9000`:

   - Windows: `VRCX.exe --debug` (opens DevTools on port 8089).
   - Linux/macOS (Electron): start it with `--hot-reload --remote-debugging-port=8089`.

   Log in, and close the DevTools window if one opens.

3. Run the benchmark from the repository root:

   ```sh
   node scripts/benchmark/run.mjs --serve master=build/bench-master --serve branch=build/bench-branch --rounds 4
   ```

   The script serves each build in turn on port 9000, reloads VRCX into it, waits for login and
   `--settle` seconds, then measures. Builds alternate every round, and the order flips each round,
   so neither build always runs first or last.

   Without `--serve`, it measures whatever VRCX currently has loaded.

`node scripts/benchmark/run.mjs --help` lists every option.

## Output

A table of medians, ranges and sample counts per build, and the change between two builds:

```
scenario | metric                              master: median (min-max) n  branch: median (min-max) n  change
favorites/worlds (first visit) | blockedMs     ...
```

Every sample, the entity ids used and the options go to `--out` (default
`benchmark-results.json`). The same user, group and world ids are used for every build in a run:
they are picked once, sorted by id, from your friends, groups and favorite worlds.
`--summary file.json` prints the table again from a saved file.

## Reading results

- Network time varies from minute to minute. Compare medians over several rounds rather than single
  runs, and look at the range.
- Timings depend on the account: someone with more friends, favorites or game log history sees larger
  numbers. Compare builds on the same account and machine.
- Background work in the app (friend updates, notifications) can add noise to any single sample.
