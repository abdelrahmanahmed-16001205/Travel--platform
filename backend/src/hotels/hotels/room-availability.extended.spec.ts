import { isRoomAvailableForStay } from './room-availability';

const d = (value: string) => new Date(`${value}T00:00:00.000Z`);
type Range = { start: Date; end: Date };

const range = (start: string, end: string): Range => ({ start: d(start), end: d(end) });

describe('isRoomAvailableForStay extended cases', () => {
  const cases: Array<[string, Range[], Range[], string, string, boolean]> = [
    ['no availability', [], [], '2035-01-01', '2035-01-03', false],
    ['single covering range', [range('2035-01-01', '2035-01-05')], [], '2035-01-01', '2035-01-03', true],
    ['exact boundaries', [range('2035-01-01', '2035-01-03')], [], '2035-01-01', '2035-01-03', true],
    ['checkout after range', [range('2035-01-01', '2035-01-03')], [], '2035-01-01', '2035-01-04', false],
    ['checkin before range', [range('2035-01-02', '2035-01-05')], [], '2035-01-01', '2035-01-03', false],
    ['middle of range', [range('2035-01-01', '2035-01-10')], [], '2035-01-04', '2035-01-06', true],
    ['one-day stay', [range('2035-01-01', '2035-01-10')], [], '2035-01-05', '2035-01-06', true],
    ['zero-length stay', [range('2035-01-01', '2035-01-10')], [], '2035-01-05', '2035-01-05', true],
    ['blocked covering stay', [range('2035-01-01', '2035-01-10')], [range('2035-01-01', '2035-01-10')], '2035-01-04', '2035-01-06', false],
    ['blocked middle', [range('2035-01-01', '2035-01-10')], [range('2035-01-04', '2035-01-06')], '2035-01-04', '2035-01-06', false],
    ['blocked before stay', [range('2035-01-01', '2035-01-10')], [range('2035-01-01', '2035-01-03')], '2035-01-04', '2035-01-06', true],
    ['blocked after stay', [range('2035-01-01', '2035-01-10')], [range('2035-01-07', '2035-01-10')], '2035-01-04', '2035-01-06', true],
    ['blocked adjacent start', [range('2035-01-01', '2035-01-10')], [range('2035-01-01', '2035-01-04')], '2035-01-04', '2035-01-06', true],
    ['blocked adjacent end', [range('2035-01-01', '2035-01-10')], [range('2035-01-06', '2035-01-10')], '2035-01-04', '2035-01-06', true],
    ['multiple availability one covers', [range('2035-01-01', '2035-01-03'), range('2035-01-04', '2035-01-10')], [], '2035-01-05', '2035-01-07', true],
    ['gap between availability', [range('2035-01-01', '2035-01-03'), range('2035-01-06', '2035-01-10')], [], '2035-01-02', '2035-01-07', false],
    ['multiple blocks one overlaps', [range('2035-01-01', '2035-01-10')], [range('2035-01-01', '2035-01-02'), range('2035-01-05', '2035-01-07')], '2035-01-04', '2035-01-06', false],
    ['multiple blocks none overlap', [range('2035-01-01', '2035-01-10')], [range('2035-01-01', '2035-01-02'), range('2035-01-08', '2035-01-10')], '2035-01-04', '2035-01-06', true],
    ['long stay spanning available ranges', [range('2035-01-01', '2035-01-05'), range('2035-01-05', '2035-01-10')], [], '2035-01-02', '2035-01-09', false],
    ['outside all ranges', [range('2035-01-01', '2035-01-05')], [], '2035-02-01', '2035-02-03', false],
    ['blocked only, no availability', [], [range('2035-01-01', '2035-01-10')], '2035-01-04', '2035-01-06', false],
    ['available range with unrelated block', [range('2035-01-01', '2035-01-10')], [range('2035-02-01', '2035-02-05')], '2035-01-04', '2035-01-06', true],
    ['single day range', [range('2035-01-05', '2035-01-06')], [], '2035-01-05', '2035-01-06', true],
    ['single day range too long stay', [range('2035-01-05', '2035-01-06')], [], '2035-01-05', '2035-01-07', false],
    ['identical blocked boundaries', [range('2035-01-01', '2035-01-10')], [range('2035-01-04', '2035-01-06')], '2035-01-01', '2035-01-10', false],
  ];

  test.each(cases)('%s', (_label, availableRanges, blockedRanges, checkIn, checkOut, expected) => {
    expect(isRoomAvailableForStay({ availableRanges, blockedRanges }, d(checkIn), d(checkOut))).toBe(expected);
  });
});
