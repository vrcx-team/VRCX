import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import dayjs from 'dayjs';
import timezone from 'dayjs/plugin/timezone';
import utc from 'dayjs/plugin/utc';

import { localDatesOfTimestamps } from '../localDatesOfTimestamps';

beforeAll(() => {
    dayjs.extend(utc);
    dayjs.extend(timezone);
});

afterAll(() => {
    dayjs.tz.setDefault();
});

function naiveLocalDates(timestamps) {
    return new Set(timestamps.map((ts) => dayjs.utc(ts).tz().format('YYYY-MM-DD')));
}

// Every 37 minutes through 2025: crosses every DST switch and local midnight at varying minutes
const timestamps = [];
for (let t = Date.UTC(2025, 0, 1); t < Date.UTC(2026, 0, 1); t += 37 * 60000) {
    timestamps.push(new Date(t).toISOString());
}

describe('localDatesOfTimestamps', () => {
    it.each([
        'UTC',
        'Europe/Berlin',
        'America/Los_Angeles',
        'Asia/Kathmandu', // +05:45
        'America/St_Johns', // -03:30 with DST
        'Australia/Lord_Howe', // 30-minute DST shift
        'Pacific/Chatham' // +12:45 with DST
    ])(
        'matches dayjs tz() for every timestamp in %s',
        (zone) => {
            dayjs.tz.setDefault(zone);
            const fast = localDatesOfTimestamps(timestamps);
            expect([...fast].sort()).toEqual([...naiveLocalDates(timestamps)].sort());
            for (const ts of timestamps.filter((_, i) => i % 97 === 0)) {
                expect(localDatesOfTimestamps([ts])).toEqual(naiveLocalDates([ts]));
            }
        },
        30000
    );

    it('maps a timestamp to the next local day across midnight', () => {
        dayjs.tz.setDefault('Asia/Kathmandu');
        expect([...localDatesOfTimestamps(['2025-06-01T18:14:59.000Z'])]).toEqual(['2025-06-01']);
        expect([...localDatesOfTimestamps(['2025-06-01T18:15:00.000Z'])]).toEqual(['2025-06-02']);
    });

    it('maps a timestamp to the previous local day across midnight', () => {
        dayjs.tz.setDefault('America/Los_Angeles');
        expect([...localDatesOfTimestamps(['2025-01-02T07:59:00.000Z'])]).toEqual(['2025-01-01']);
        expect([...localDatesOfTimestamps(['2025-01-02T08:00:00.000Z'])]).toEqual(['2025-01-02']);
    });

    it('falls back to dayjs for timestamps it cannot read', () => {
        dayjs.tz.setDefault('UTC');
        expect([...localDatesOfTimestamps(['2025-03-04 10:00:00'])]).toEqual(['2025-03-04']);
    });
});
