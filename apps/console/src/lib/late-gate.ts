/**
 * Late in the evening the gates already open for the first slots of the next day (30 minutes before a
 * slot), so from 22:00 IST the offline list adds tomorrow's bookings to today's. Each booking carries its
 * own gate window, so the merged list never admits anyone outside it.
 */
export function needsTomorrow(now = Date.now()): boolean {
  return Number(new Date(now + 330 * 60_000).toISOString().slice(11, 13)) >= 22;
}
