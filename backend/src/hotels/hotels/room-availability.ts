type DateRange = { start: Date; end: Date };

export function isRoomAvailableForStay(
  room: { availableRanges: DateRange[]; blockedRanges: DateRange[] },
  checkIn: Date,
  checkOut: Date,
) {
  return (
    room.availableRanges.some((range) => range.start <= checkIn && range.end >= checkOut) &&
    !room.blockedRanges.some((range) => range.start < checkOut && range.end > checkIn)
  );
}
