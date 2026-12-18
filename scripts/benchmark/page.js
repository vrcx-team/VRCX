// Injected into the VRCX page by run.mjs over the Chrome DevTools Protocol.
// Only measures: it opens dialogs and pages the way a user would and records timings.
// The last expression is the installer; run.mjs evaluates this file as-is.
(() => {
    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

    const appRoot = () => document.querySelector('#root')?.__vue_app__;
    const store = (id) => appRoot()?.config.globalProperties.$pinia._s.get(id);
    const router = () => appRoot()?.config.globalProperties.$router;
    const coordinators = () => window.$coordinators;

    // ---- API request tracking (wraps the WebApi bridge, same object on CEF and Electron)
    const requests = [];
    let inflight = 0;
    if (window.WebApi && !window.WebApi.__benchWrapped) {
        for (const method of ['ExecuteJson', 'Execute']) {
            const original = window.WebApi[method];
            if (typeof original !== 'function') {
                continue;
            }
            window.WebApi[method] = function (...args) {
                const start = performance.now();
                let url = '?';
                try {
                    const options = typeof args[0] === 'string' ? JSON.parse(args[0]) : args[0];
                    url = String(options?.url ?? '')
                        .replace(/^https:\/\/[^/]+\/api\/1\//, '')
                        .split('?')[0]
                        .replace(/(usr|grp|wrld|avtr|file|gcal|ggal)_[0-9a-f-]+/g, '$1')
                        .replace(/:[^/]+/, ':instance');
                } catch {
                    // keep '?'
                }
                inflight++;
                const result = original.apply(this, args);
                Promise.resolve(result).finally(() => {
                    inflight--;
                    requests.push({ url, start, end: performance.now() });
                });
                return result;
            };
        }
        window.WebApi.__benchWrapped = true;
    }

    // ---- Main-thread blocking
    const longTasks = [];
    new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
            longTasks.push(entry.duration);
        }
    }).observe({ entryTypes: ['longtask'] });

    /**
     * Runs an action and samples every frame until `isReady` holds and the network has been
     * quiet for `quietMs`, or `maxMs` passes.
     *
     * @param {() => unknown} action
     * @param {Record<string, () => boolean>} marks Named conditions; the first frame each holds is recorded
     * @param {{ maxMs?: number; quietMs?: number; minFrames?: number }} [options]
     */
    async function measure(action, marks = {}, { maxMs = 15000, quietMs = 1200, minFrames = 60 } = {}) {
        while (inflight > 0) {
            await sleep(100);
        }
        await sleep(300);
        requests.length = 0;
        longTasks.length = 0;
        const t0 = performance.now();
        const markTimes = {};
        let worstFrameMs = 0;
        let last = t0;
        let quietSince = 0;
        let frames = 0;
        await action();
        while (performance.now() - t0 < maxMs) {
            await frame();
            // rAF timestamps are the frame's start and can predate t0; time the check itself.
            const now = performance.now();
            frames++;
            worstFrameMs = Math.max(worstFrameMs, now - last);
            last = now;
            for (const [name, check] of Object.entries(marks)) {
                if (markTimes[name] === undefined && check()) {
                    markTimes[name] = now - t0;
                }
            }
            const allMarked = Object.keys(marks).every((name) => markTimes[name] !== undefined);
            if (inflight === 0 && allMarked && frames >= minFrames) {
                quietSince ||= now;
                if (now - quietSince >= quietMs) {
                    break;
                }
            } else {
                quietSince = 0;
            }
        }
        const round = (value) => (value === undefined ? null : Math.round(value));
        const lastRequestEnd = requests.reduce((max, r) => Math.max(max, r.end), t0);
        const byEndpoint = {};
        for (const r of requests) {
            byEndpoint[r.url] = (byEndpoint[r.url] ?? 0) + 1;
        }
        return {
            ...Object.fromEntries(Object.entries(marks).map(([name]) => [`${name}Ms`, round(markTimes[name])])),
            requestsDoneMs: requests.length ? round(lastRequestEnd - t0) : 0,
            requests: requests.length,
            blockedMs: round(longTasks.reduce((sum, d) => sum + d, 0)),
            longestTaskMs: round(longTasks.reduce((max, d) => Math.max(max, d), 0)),
            worstFrameMs: round(worstFrameMs),
            byEndpoint
        };
    }

    const dialogText = () => [...document.querySelectorAll('[role=dialog]')].map((d) => d.textContent).join('\n');

    async function closeDialogs() {
        store('Ui')?.closeMainDialog?.();
        await sleep(800);
    }

    return {
        /** Logged in and the friends list has loaded. */
        isReady() {
            return Boolean(store('User')?.currentUser?.id && store('Friend')?.friends?.size > 0);
        },

        /** Entity ids to measure: sorted so repeated runs on the same account pick the same ones. */
        pickIds(count) {
            const sorted = (iterable) => [...iterable].filter(Boolean).sort().slice(0, count);
            return {
                users: sorted(store('Friend').friends.keys()),
                groups: sorted(store('Group').currentUserGroups.keys()),
                worlds: sorted(store('Favorite').favoriteWorlds.map((f) => f.id ?? f.favoriteId))
            };
        },

        async visitPage(path) {
            await router().push('/settings');
            await sleep(1000);
            return measure(() => router().push(`/${path}`), {}, { minFrames: 120, quietMs: 800 });
        },

        async openUser(userId) {
            await closeDialogs();
            const D = store('User').userDialog;
            return measure(() => coordinators().user.showUserDialog(userId), {
                nameVisible: () =>
                    D.id === userId && Boolean(D.ref?.displayName) && dialogText().includes(D.ref.displayName),
                loaded: () => D.id === userId && D.loading === false && D.ref?.id === userId
            });
        },

        async openGroup(groupId) {
            await closeDialogs();
            const D = store('Group').groupDialog;
            const result = await measure(() => coordinators().group.showGroupDialog(groupId), {
                nameVisible: () => D.id === groupId && Boolean(D.ref?.name) && dialogText().includes(D.ref.name),
                loaded: () => D.id === groupId && D.loading === false && D.ref?.id === groupId
            });
            return { ...result, posts: D.posts?.length ?? 0 };
        },

        async openWorld(worldId) {
            await closeDialogs();
            const D = store('World').worldDialog;
            return measure(() => coordinators().world.showWorldDialog(worldId), {
                nameVisible: () => D.id === worldId && Boolean(D.ref?.name) && dialogText().includes(D.ref.name),
                loaded: () => D.id === worldId && D.loading === false && D.ref?.id === worldId
            });
        },

        async finish() {
            await closeDialogs();
            await router().push('/feed');
        }
    };
})();
