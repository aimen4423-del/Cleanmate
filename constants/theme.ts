export const Colors = {
  background: '#0B131E',
  surface: '#111B29',
  surfaceElevated: '#172334',
  border: '#1E2D42',
  primary: '#C25E16',
  primaryPressed: '#A34D10',
  primarySoft: 'rgba(194, 94, 22, 0.16)',
  success: '#2E8B57',
  successSoft: 'rgba(46, 139, 87, 0.18)',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.16)',
  warning: '#D97706',
  textPrimary: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
};

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
