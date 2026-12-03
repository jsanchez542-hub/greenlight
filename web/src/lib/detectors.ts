import type { DetectorName, Severity } from 'greenlight-n8n';

/** What each check can raise, the most serious first. */
export const detectorSeverities: Record<DetectorName, readonly [Severity, ...Severity[]]> = {
  'silent-error': ['critical', 'warning'],
  'duration-drift': ['warning'],
  silence: ['critical'],
  'frequency-drop': ['warning'],
};
