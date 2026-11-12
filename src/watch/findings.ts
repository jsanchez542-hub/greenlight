import type { DetectorName, Finding, Severity } from '../analysis/types.js';

export interface TrackedFinding {
  key: string;
  workflowId: string;
  workflowName: string;
  detector: DetectorName;
  severity: Severity;
  /**
   * The most serious the finding has been since it appeared, which is as far as it has been
   * announced. Absent in older state files, where it is the severity itself.
   */
  peakSeverity?: Severity;
  summary: string;
  /** What the summary was built from, so it can be told again in another language. Absent in older state files. */
  evidence?: Finding['evidence'];
  missedScans: number;
}

export type FindingTracker = Record<string, TrackedFinding>;

export interface FindingChanges {
  tracked: FindingTracker;
  added: TrackedFinding[];
  resolved: TrackedFinding[];
}

const severityRank: Record<Severity, number> = { warning: 1, critical: 2 };

export function atLeast(severity: Severity, minimum: Severity): boolean {
  return severityRank[severity] >= severityRank[minimum];
}

export function peakOf(finding: TrackedFinding): Severity {
  return finding.peakSeverity ?? finding.severity;
}

/**
 * A finding is identified by its workflow, its check and, for silent errors, the node.
 * The summary is left out on purpose: it carries counts that change from scan to scan.
 */
export function findingKey(finding: Finding): string {
  const node = finding.evidence['node'];
  const base = `${finding.workflowId}:${finding.detector}`;
  return typeof node === 'string' ? `${base}:${node}` : base;
}

/**
 * Compares this scan with what was tracked before. A finding that disappears is only
 * called resolved after it stays away for `clearAfterScans` scans in a row, because some
 * checks look at a moving window and a borderline case would otherwise alert every other scan.
 *
 * A finding counts as added again when it becomes more serious than it has ever been, so a
 * warning that turns critical is not left as old news. Going back down, or back up to where
 * it had been, adds nothing.
 */
export function trackFindings(
  previous: FindingTracker,
  findings: Finding[],
  clearAfterScans: number,
): FindingChanges {
  const tracked: FindingTracker = {};
  const added: TrackedFinding[] = [];

  for (const finding of findings) {
    const key = findingKey(finding);
    const earlier = previous[key];
    const worseThanEver = earlier !== undefined && severityRank[finding.severity] > severityRank[peakOf(earlier)];
    tracked[key] = {
      key,
      workflowId: finding.workflowId,
      workflowName: finding.workflowName,
      detector: finding.detector,
      severity: finding.severity,
      peakSeverity: earlier === undefined || worseThanEver ? finding.severity : peakOf(earlier),
      summary: finding.summary,
      evidence: finding.evidence,
      missedScans: 0,
    };
    if (earlier === undefined || worseThanEver) {
      added.push(tracked[key]);
    }
  }

  const resolved: TrackedFinding[] = [];
  for (const [key, earlier] of Object.entries(previous)) {
    if (tracked[key] !== undefined) {
      continue;
    }
    const missedScans = earlier.missedScans + 1;
    if (missedScans >= clearAfterScans) {
      resolved.push(earlier);
    } else {
      tracked[key] = { ...earlier, missedScans };
    }
  }

  return { tracked, added, resolved };
}
