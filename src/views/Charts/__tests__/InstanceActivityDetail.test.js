import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import { nextTick, ref } from 'vue';

import dayjs from 'dayjs';

const mocks = vi.hoisted(() => ({
    init: vi.fn(),
    isDarkMode: null
}));

vi.mock('echarts', () => ({ init: mocks.init }));
vi.mock('pinia', async (importOriginal) => ({ ...(await importOriginal()), storeToRefs: (store) => store }));
vi.mock('../../../stores', () => ({
    useAppearanceSettingsStore: () => ({ isDarkMode: mocks.isDarkMode, dtHour12: ref(false) }),
    useUserStore: () => ({ currentUser: ref({ id: 'usr_me' }) })
}));
vi.mock('../../../shared/utils', () => ({ timeToText: String }));
vi.mock('../../../coordinators/userCoordinator', () => ({ showUserDialog: vi.fn() }));
vi.mock('../components/InstanceActivityTooltip.jsx', () => ({ default: () => '' }));
vi.mock('@/components/ui/data-table', () => ({ DataTableEmpty: { template: '<i />' } }));

import InstanceActivityDetail from '../components/InstanceActivityDetail.vue';

function createChart() {
    return {
        clear: vi.fn(),
        dispose: vi.fn(),
        off: vi.fn(),
        on: vi.fn(),
        resize: vi.fn(),
        setOption: vi.fn()
    };
}

function mountDetail() {
    return mount(InstanceActivityDetail, {
        props: {
            barWidth: 10,
            activityDetailData: [
                {
                    user_id: 'usr_me',
                    display_name: 'me',
                    location: 'wrld_1:1',
                    time: 1000,
                    joinTime: dayjs(1000),
                    leaveTime: dayjs(2000)
                }
            ]
        },
        global: { stubs: { Location: true } }
    });
}

describe('InstanceActivityDetail.vue', () => {
    let charts;

    beforeEach(() => {
        vi.useFakeTimers();
        charts = [];
        mocks.isDarkMode = ref(false);
        mocks.init.mockReset().mockImplementation(() => {
            const chart = createChart();
            charts.push(chart);
            return chart;
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    test('disposes the chart on unmount', async () => {
        const wrapper = mountDetail();
        await nextTick();
        vi.runAllTimers();
        expect(charts).toHaveLength(1);
        expect(charts[0].setOption).toHaveBeenCalledTimes(1);

        wrapper.unmount();
        expect(charts[0].dispose).toHaveBeenCalledTimes(1);
    });

    test('disposes both charts after a theme change', async () => {
        const wrapper = mountDetail();
        await nextTick();
        mocks.isDarkMode.value = true;
        await nextTick();
        expect(charts).toHaveLength(2);

        wrapper.unmount();
        expect(charts.map((chart) => chart.dispose.mock.calls.length)).toEqual([1, 1]);
    });

    test('does not draw when unmounted before the delayed first draw', async () => {
        const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
        const wrapper = mountDetail();
        await nextTick();
        wrapper.unmount();
        vi.runAllTimers();

        expect(charts[0].dispose).toHaveBeenCalledTimes(1);
        expect(charts[0].setOption).not.toHaveBeenCalled();
        expect(consoleError).not.toHaveBeenCalled();
    });

    test('creates no chart when unmounted right after mounting', async () => {
        const wrapper = mountDetail();
        expect(() => wrapper.unmount()).not.toThrow();
        await nextTick();
        vi.runAllTimers();

        expect(mocks.init).not.toHaveBeenCalled();
    });
});
