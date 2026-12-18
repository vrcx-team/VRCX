import dayjs from 'dayjs';

const MINUTES_PER_DAY = 1440;
const MS_PER_DAY = 86400000;

/**
 * Local calendar dates (YYYY-MM-DD, dayjs default time zone) of UTC ISO timestamps.
 *
 * Same result as `dayjs.utc(ts).tz().format('YYYY-MM-DD')` for every timestamp, but dayjs
 * tz() is slow (tens of microseconds a call) and the join/leave log can hold hundreds of
 * thousands of rows. tz() is called twice per UTC day to read the zone offset at the day's
 * start and end. When they match, the offset is fixed for that whole day and each local
 * date follows from it. On the few days whose offset changes (DST), every timestamp of that
 * day still goes through tz().
 *
 * @param {Iterable<string>} utcTimestamps
 * @returns {Set<string>}
 */
export function localDatesOfTimestamps(utcTimestamps) {
    const dates = new Set();
    const offsetByUtcDay = new Map();
    for (const timestamp of utcTimestamps) {
        const minuteOfDay =
            typeof timestamp === 'string' && timestamp[10] === 'T'
                ? Number(timestamp.slice(11, 13)) * 60 + Number(timestamp.slice(14, 16))
                : NaN;
        if (Number.isNaN(minuteOfDay)) {
            dates.add(dayjs.utc(timestamp).tz().format('YYYY-MM-DD'));
            continue;
        }
        const utcDay = timestamp.slice(0, 10);
        let offset = offsetByUtcDay.get(utcDay);
        if (offset === undefined) {
            const startOffset = dayjs.utc(`${utcDay}T00:00:00Z`).tz().utcOffset();
            const endOffset = dayjs.utc(`${utcDay}T23:59:59Z`).tz().utcOffset();
            offset = startOffset === endOffset ? startOffset : null;
            offsetByUtcDay.set(utcDay, offset);
        }
        if (offset === null) {
            dates.add(dayjs.utc(timestamp).tz().format('YYYY-MM-DD'));
            continue;
        }
        const localMinute = minuteOfDay + offset;
        const dayShift = localMinute < 0 ? -1 : localMinute >= MINUTES_PER_DAY ? 1 : 0;
        dates.add(
            dayShift === 0
                ? utcDay
                : new Date(Date.parse(`${utcDay}T00:00:00Z`) + dayShift * MS_PER_DAY).toISOString().slice(0, 10)
        );
    }
    return dates;
}
