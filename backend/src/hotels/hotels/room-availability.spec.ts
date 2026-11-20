import { isRoomAvailableForStay } from './room-availability';

describe('isRoomAvailableForStay', () => {
  const checkIn = new Date('2030-07-10T00:00:00.000Z');
  const checkOut = new Date('2030-07-13T00:00:00.000Z');
  const availableRange = { start: new Date('2030-07-01T00:00:00.000Z'), end: checkOut };

  it('requires an availability range to cover the full stay', () => {
    expect(isRoomAvailableForStay(
      { availableRanges: [availableRange], blockedRanges: [] },
      checkIn,
      checkOut,
    )).toBe(true);

    expect(isRoomAvailableForStay(
      {
        availableRanges: [{ start: checkIn, end: new Date('2030-07-12T00:00:00.000Z') }],
        blockedRanges: [],
      },
      checkIn,
      checkOut,
    )).toBe(false);
  });

  it('rejects any stay that overlaps a blocked range', () => {
    expect(isRoomAvailableForStay(
      {
        availableRanges: [availableRange],
        blockedRanges: [{ start: new Date('2030-07-12T00:00:00.000Z'), end: new Date('2030-07-14T00:00:00.000Z') }],
      },
      checkIn,
      checkOut,
    )).toBe(false);
  });

  it('allows a blocked range that begins at checkout', () => {
    expect(isRoomAvailableForStay(
      {
        availableRanges: [availableRange],
        blockedRanges: [{ start: checkOut, end: new Date('2030-07-14T00:00:00.000Z') }],
      },
      checkIn,
      checkOut,
    )).toBe(true);
  });
});
