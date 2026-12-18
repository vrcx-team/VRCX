#!/usr/bin/env node
// Benchmarks VRCX's frontend inside a running VRCX over the Chrome DevTools Protocol.
// See README.md in this folder for setup. No dependencies beyond Node 22+.
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const DEFAULT_PAGES = [
    'favorites/worlds',
    'favorites/avatars',
    'favorites/friends',
    'friends-locations',
    'social/friend-list',
    'player-list',
    'game-log',
    'charts',
    'feed'
];

const { values: args } = parseArgs({
    options: {
        serve: { type: 'string', multiple: true, default: [] },
        port: { type: 'string', default: '9000' },
        'cdp-port': { type: 'string', default: '8089' },
        rounds: { type: 'string', default: '3' },
        count: { type: 'string', default: '3' },
        settle: { type: 'string', default: '20' },
        pages: { type: 'string', default: DEFAULT_PAGES.join(',') },
        skip: { type: 'string', default: '' },
        out: { type: 'string', default: 'benchmark-results.json' },
        summary: { type: 'string' },
        help: { type: 'boolean', default: false }
    }
});

if (args.help) {
    console.log(`Usage:
  node scripts/benchmark/run.mjs [--serve name=dir ...] [options]
  node scripts/benchmark/run.mjs --summary results.json

  --serve name=dir   Frontend build to test (output of \`vite build src\`). Repeat to compare builds;
                     they are served in turn on http://localhost:<port> and alternated every round.
                     Without --serve, the page VRCX has open is measured as-is.
  --port 9000        Port for --serve. VRCX started with --debug (CEF) or --hot-reload (Electron)
                     loads http://localhost:9000.
  --cdp-port 8089    VRCX's DevTools port.
  --rounds 3         Rounds per build. Each round reloads the app.
  --count 3          Users, groups and worlds opened per round.
  --settle 20        Seconds to wait after login before measuring.
  --pages a,b        Pages to visit (router paths). Default: ${DEFAULT_PAGES.join(',')}
  --skip x,y         Skip parts: pages, users, groups, worlds.
  --out file.json    Raw samples and summary.
  --summary file     Print the summary of a saved results file and exit.`);
    process.exit(0);
}

// ---------------------------------------------------------------- summary

const median = (values) => {
    const sorted = values.toSorted((a, b) => a - b);
    const mid = sorted.length >> 1;
    return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
};

const SUMMARY_METRICS = {
    page: ['blockedMs', 'worstFrameMs'],
    user: ['nameVisibleMs', 'loadedMs', 'requestsDoneMs', 'requests'],
    group: ['nameVisibleMs', 'loadedMs', 'requestsDoneMs', 'requests'],
    world: ['nameVisibleMs', 'loadedMs', 'requestsDoneMs', 'requests']
};

function summarize(results) {
    const builds = [...new Set(results.samples.map((s) => s.build))];
    const rows = new Map();
    for (const sample of results.samples) {
        for (const metric of SUMMARY_METRICS[sample.kind]) {
            const value = sample.result[metric];
            if (typeof value !== 'number') {
                continue;
            }
            const key = `${sample.kind === 'page' ? sample.target : sample.kind + ' dialog'} | ${metric}`;
            if (!rows.has(key)) {
                rows.set(key, Object.fromEntries(builds.map((b) => [b, []])));
            }
            rows.get(key)[sample.build].push(value);
        }
    }
    const lines = [];
    const header = ['scenario | metric', ...builds.map((b) => `${b}: median (min-max) n`)];
    if (builds.length === 2) {
        header.push(`change`);
    }
    lines.push(header);
    for (const [key, perBuild] of rows) {
        const cells = [key];
        const medians = [];
        for (const build of builds) {
            const values = perBuild[build];
            if (!values.length) {
                cells.push('-');
                medians.push(null);
                continue;
            }
            const m = median(values);
            medians.push(m);
            cells.push(`${m} (${Math.min(...values)}-${Math.max(...values)}) n=${values.length}`);
        }
        if (builds.length === 2) {
            const [a, b] = medians;
            cells.push(
                a === null || b === null
                    ? '-'
                    : a === 0
                      ? b === 0
                          ? '0%'
                          : 'n/a'
                      : `${Math.round(((b - a) / a) * 100)}%`
            );
        }
        lines.push(cells);
    }
    const widths = lines[0].map((_, i) => Math.max(...lines.map((l) => String(l[i]).length)));
    return lines.map((l) => l.map((c, i) => String(c).padEnd(widths[i])).join('  ')).join('\n');
}

if (args.summary) {
    console.log(summarize(JSON.parse(readFileSync(args.summary, 'utf8'))));
    process.exit(0);
}

// ---------------------------------------------------------------- static server

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.wasm': 'application/wasm',
    '.mp3': 'audio/mpeg',
    '.ogg': 'audio/ogg',
    '.wav': 'audio/wav'
};

const builds = args.serve.map((spec) => {
    const eq = spec.indexOf('=');
    if (eq < 1) {
        throw new Error(`--serve expects name=dir, got "${spec}"`);
    }
    const dir = resolve(spec.slice(eq + 1));
    if (!existsSync(join(dir, 'index.html'))) {
        throw new Error(`${dir} has no index.html; build it with: npx vite build src --outDir <dir>`);
    }
    return { name: spec.slice(0, eq), dir };
});

let servedDir = null;
let server = null;
if (builds.length) {
    server = createServer((req, res) => {
        const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
        let file = resolve(servedDir, `.${path}`);
        if (file !== servedDir && !file.startsWith(servedDir + sep)) {
            res.writeHead(403).end();
            return;
        }
        if (!existsSync(file) || statSync(file).isDirectory()) {
            file = join(servedDir, 'index.html');
        }
        res.writeHead(200, {
            'Content-Type': MIME[extname(file).toLowerCase()] ?? 'application/octet-stream',
            'Cache-Control': 'no-store'
        });
        createReadStream(file).pipe(res);
    });
    await new Promise((ok, fail) => server.once('error', fail).listen(Number(args.port), '127.0.0.1', ok));
}

// ---------------------------------------------------------------- DevTools connection

async function connect() {
    const url = `http://127.0.0.1:${args['cdp-port']}/json/list`;
    let targets;
    try {
        targets = await (await fetch(url)).json();
    } catch {
        throw new Error(`No DevTools endpoint at ${url}. Start VRCX with --debug (see README.md).`);
    }
    const pages = targets.filter(
        (t) => t.type === 'page' && !t.url.startsWith('devtools://') && !/vr\.html|offscreen/.test(t.url)
    );
    const page = pages.find((t) => t.url.includes('index.html')) ?? pages[0];
    if (!page) {
        throw new Error('VRCX main window not found among DevTools targets.');
    }
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    const pending = new Map();
    let nextId = 0;
    ws.onmessage = (message) => {
        const data = JSON.parse(message.data);
        pending.get(data.id)?.(data);
        pending.delete(data.id);
    };
    await new Promise((ok, fail) => {
        ws.onopen = ok;
        ws.onerror = fail;
    });
    const send = (method, params = {}) =>
        new Promise((ok) => {
            const id = ++nextId;
            pending.set(id, ok);
            ws.send(JSON.stringify({ id, method, params }));
        });
    const evaluate = async (expression) => {
        const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (result?.exceptionDetails) {
            throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
        }
        return result?.result?.value;
    };
    return { send, evaluate, close: () => ws.close() };
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const pageScript = readFileSync(fileURLToPath(new URL('./page.js', import.meta.url)), 'utf8');
const bench = (call) => `window.__vrcxBench.${call}`;

async function loadBuild(cdp, url) {
    if (url) {
        await cdp.send('Page.navigate', { url });
    }
    for (let waited = 0; ; waited += 2) {
        await sleep(2000);
        const ready = await cdp
            .evaluate(
                `(() => { const r = document.querySelector('#root')?.__vue_app__; if (!r || !window.$coordinators) return false;
                  if (!window.__vrcxBench) window.__vrcxBench = ${pageScript}; return window.__vrcxBench.isReady(); })()`
            )
            .catch(() => false);
        if (ready) {
            break;
        }
        if (waited > 180) {
            throw new Error('VRCX did not finish logging in within 3 minutes. Is it logged in?');
        }
    }
    await sleep(Number(args.settle) * 1000);
}

// ---------------------------------------------------------------- run

const skip = new Set(args.skip.split(',').filter(Boolean));
const pages = args.pages.split(',').filter(Boolean);
const cdp = await connect();
const runs = builds.length ? builds : [{ name: 'current', dir: null }];
const results = {
    startedAt: new Date().toISOString(),
    options: {
        rounds: Number(args.rounds),
        count: Number(args.count),
        settle: Number(args.settle),
        pages,
        skip: [...skip]
    },
    builds: runs.map((b) => b.name),
    ids: null,
    samples: []
};

const save = () => writeFileSync(args.out, JSON.stringify(results, null, 2));
const record = (build, round, kind, target, result) => {
    results.samples.push({ build, round, kind, target, result });
    const shown = ['nameVisibleMs', 'loadedMs', 'requests', 'blockedMs', 'worstFrameMs']
        .filter((k) => result[k] !== undefined)
        .map((k) => `${k}=${result[k]}`)
        .join(' ');
    console.log(`  ${kind.padEnd(5)} ${String(target).slice(0, 34).padEnd(34)} ${shown}`);
};

try {
    for (let round = 1; round <= Number(args.rounds); round++) {
        // Alternate the order each round so neither build always runs first.
        const order = round % 2 ? runs : runs.toReversed();
        for (const build of order) {
            console.log(`round ${round}/${args.rounds}: ${build.name}`);
            servedDir = build.dir;
            await loadBuild(cdp, build.dir ? `http://localhost:${args.port}/index.html` : null);
            results.ids ??= await cdp.evaluate(bench(`pickIds(${Number(args.count)})`));
            const { users, groups, worlds } = results.ids;

            if (!skip.has('pages')) {
                for (const [index, path] of pages.entries()) {
                    // The first page of a fresh load includes one-time setup; label it so it is compared separately.
                    const label = index === 0 ? `${path} (first visit)` : path;
                    record(
                        build.name,
                        round,
                        'page',
                        label,
                        await cdp.evaluate(bench(`visitPage(${JSON.stringify(path)})`))
                    );
                }
            }
            for (const [kind, ids, method] of [
                ['user', users, 'openUser'],
                ['group', groups, 'openGroup'],
                ['world', worlds, 'openWorld']
            ]) {
                if (skip.has(`${kind}s`)) {
                    continue;
                }
                for (const id of ids) {
                    record(build.name, round, kind, id, await cdp.evaluate(bench(`${method}(${JSON.stringify(id)})`)));
                }
            }
            await cdp.evaluate(bench('finish()'));
            save();
        }
    }
} finally {
    cdp.close();
    server?.close();
    save();
}

console.log(`\n${summarize(results)}\n\nRaw samples: ${args.out}`);
