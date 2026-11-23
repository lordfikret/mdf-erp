export function recentGkkTrackingRange(today = new Date()) {
  const to = new Date(today);
  to.setHours(0, 0, 0, 0);
  const from = new Date(to);
  from.setDate(from.getDate() - 6);
  return { from, to };
}
