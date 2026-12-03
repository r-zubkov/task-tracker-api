export function isScheduleValid(
  start: Date | null | undefined,
  end: Date | null | undefined,
): boolean {
  return !start || !end || end >= start;
}
