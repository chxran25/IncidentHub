// Display helpers shared by several pages.

export function formatDuration(minutes) {
  if (minutes == null) return '–';
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h < 24) return m ? `${h}h ${m}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return h % 24 ? `${d}d ${h % 24}h` : `${d}d`;
}

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

export function timeAgo(date) {
  const seconds = Math.round((new Date(date) - Date.now()) / 1000);
  const units = [
    ['day', 86400],
    ['hour', 3600],
    ['minute', 60],
  ];
  for (const [unit, size] of units) {
    if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
  }
  return 'just now';
}

export function formatDateTime(date) {
  return new Date(date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export const STATUS_LABELS = {
  open: 'Open',
  investigating: 'Investigating',
  identified: 'Identified',
  monitoring: 'Monitoring',
  resolved: 'Resolved',
};

// Button text for moving TO a status (from the incident's current status).
export function transitionLabel(from, to) {
  if (from === 'resolved' && to === 'investigating') return 'Reopen';
  if (from === 'monitoring' && to === 'investigating') return 'Fix didn’t hold';
  return {
    investigating: 'Start investigating',
    identified: 'Cause identified',
    monitoring: 'Fix deployed, monitor',
    resolved: 'Resolve',
  }[to];
}
