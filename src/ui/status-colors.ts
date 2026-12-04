/**
 * Status and error text colours. styles.css mirrors these as --status-fg, --status-bg, --error-fg and --error-bg;
 * keep both in step. tests/ui/layout.test.ts asserts a contrast ratio of at least 7:1 for each pair.
 */
export const STATUS_COLORS = {
  statusFg: '#ffffff',
  statusBg: '#120a1c',
  errorFg: '#ffe066',
  errorBg: '#120a1c',
} as const;
