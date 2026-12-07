import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key) => key }) }));
vi.mock('../../vr', () => ({ useVrStore: () => ({}) }));
vi.mock('../../modal', () => ({ useModalStore: () => ({}) }));
vi.mock('../../../services/config', () => ({
    default: {
        getBool: vi.fn((key, defaultValue) =>
            Promise.resolve(key === 'VRCX_notificationAlarmRepeat' ? true : defaultValue)
        ),
        getInt: vi.fn((_key, defaultValue) => Promise.resolve(defaultValue)),
        getString: vi.fn((_key, defaultValue) => Promise.resolve(defaultValue)),
        setBool: vi.fn(),
        setString: vi.fn(),
        remove: vi.fn()
    }
}));

const { useNotificationsSettingsStore } = await import('../notifications');

// Fake AudioContext: records each chime so the test can end it on demand.
let chimes;
class FakeAudioContext {
    currentTime = 0;
    destination = {};
    constructor() {
        this.oscillators = [];
        chimes.push(this);
    }
    createGain() {
        return {
            gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
            connect() {}
        };
    }
    createOscillator() {
        const osc = { frequency: {}, connect() {}, start() {}, stop() {} };
        this.oscillators.push(osc);
        return osc;
    }
    close() {
        return Promise.resolve();
    }
}
const endChime = (i) => chimes[i].oscillators[1].onended();

describe('notification alarm repeat', () => {
    let store;

    beforeEach(async () => {
        vi.useFakeTimers();
        chimes = [];
        vi.stubGlobal('AudioContext', FakeAudioContext);
        vi.spyOn(document, 'hasFocus').mockReturnValue(false);
        setActivePinia(createPinia());
        store = useNotificationsSettingsStore();
        // config mock turns repeat on; wait for the store's async init to load it
        await vi.waitFor(() => expect(store.notificationAlarmRepeat).toBe(true));
    });

    afterEach(() => {
        store.stopNotificationAlarm();
        vi.useRealTimers();
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('repeats the chime while unfocused and stops on window focus', async () => {
        await store.playNotificationAlarm({ repeat: true });
        endChime(0);
        vi.advanceTimersByTime(1000);
        expect(chimes).toHaveLength(2);
        expect(store.isNotificationAlarmPlaying).toBe(true);

        window.dispatchEvent(new Event('focus'));
        expect(store.isNotificationAlarmPlaying).toBe(false);
        endChime(1);
        vi.advanceTimersByTime(5000);
        expect(chimes).toHaveLength(2);
    });

    it('stops at the cap', async () => {
        await store.playNotificationAlarm({ repeat: true });
        vi.advanceTimersByTime(60_000);
        expect(store.isNotificationAlarmPlaying).toBe(false);
    });

    it('preview plays once', async () => {
        await store.playNotificationAlarm();
        endChime(0);
        vi.advanceTimersByTime(5000);
        expect(chimes).toHaveLength(1);
        expect(store.isNotificationAlarmPlaying).toBe(false);
    });

    it('plays once when the setting is off', async () => {
        store.setNotificationAlarmRepeat();
        await store.playNotificationAlarm({ repeat: true });
        endChime(0);
        vi.advanceTimersByTime(5000);
        expect(chimes).toHaveLength(1);
    });

    it('overlapping alarms during the first sound load leave no orphaned loop', async () => {
        const audios = [];
        vi.stubGlobal(
            'Audio',
            class {
                constructor() {
                    this.playing = false;
                    audios.push(this);
                }
                play() {
                    this.playing = true;
                    return Promise.resolve();
                }
                pause() {
                    this.playing = false;
                }
            }
        );
        const loads = [];
        vi.stubGlobal('AppApi', { GetAudioBase64: () => new Promise((resolve) => loads.push(resolve)) });
        store.notificationAlarmSound = '/alarm.wav';

        const first = store.playNotificationAlarm({ repeat: true });
        const second = store.playNotificationAlarm({ repeat: true });
        loads[0]('AAAA');
        await first;
        loads[1]('AAAA');
        await second;

        window.dispatchEvent(new Event('focus'));
        expect(audios.filter((a) => a.playing)).toHaveLength(0);
    });
});
