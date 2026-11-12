import { readNodeRuns, type RunView } from '../../n8n/run-data.js';
import { isRecord, type JsonRecord } from '../../n8n/shape.js';
import type { Workflow } from '../../n8n/types.js';
import type { Detector, Finding } from '../types.js';

/**
 * An agent is handed the error of a tool and can go on without it, so a tool that fails now and
 * then is a warning. It is critical when it failed every time, in at least this many executions.
 */
const MIN_EXECUTIONS_FOR_CRITICAL = 3;

function emitsError(runs: readonly RunView[]): boolean {
  return runs.some((run) => (run.outputs.get('main') ?? []).some((json) => Object.hasOwn(json, 'error')));
}

/**
 * What n8n writes as the output of a step that failed and was told to continue: an `error` and
 * nothing else, with a name, a message and a stack. A tool can answer with a document of its
 * own that has a field called "error", which is an answer and not a failure, so anything looser
 * than this is left alone.
 */
function isErrorWrittenByN8n(json: JsonRecord): boolean {
  const error = json['error'];
  return (
    Object.keys(json).length === 1 &&
    isRecord(error) &&
    typeof error['name'] === 'string' &&
    typeof error['message'] === 'string' &&
    typeof error['stack'] === 'string'
  );
}

function toolFailed(runs: readonly RunView[]): boolean {
  return runs.some(
    (run) =>
      run.failed || run.executionStatus === 'error' || (run.outputs.get('ai_tool') ?? []).some(isErrorWrittenByN8n),
  );
}

function addOne(tally: Map<string, number>, nodeName: string): void {
  tally.set(nodeName, (tally.get(nodeName) ?? 0) + 1);
}

function mostOftenFirst(tally: Map<string, number>): Array<[string, number]> {
  return [...tally].sort((a, b) => b[1] - a[1]);
}

function howOften(failures: number, inspected: number): string {
  return inspected === 1
    ? 'the last successful execution'
    : `${failures} of the last ${inspected} successful executions`;
}

function failingStep(workflow: Workflow, nodeName: string, failures: number, inspected: number): Finding {
  return {
    workflowId: workflow.id,
    workflowName: workflow.name,
    detector: 'silent-error',
    severity: 'critical',
    summary: `"${nodeName}" emitted an error in ${howOften(failures, inspected)}. The workflow reports success while this step fails.`,
    evidence: {
      node: nodeName,
      executionsWithError: failures,
      executionsInspected: inspected,
    },
  };
}

function failingTool(
  workflow: Workflow,
  nodeName: string,
  agents: readonly string[],
  failures: number,
  inspected: number,
): Finding {
  const everyTime = failures === inspected && inspected >= MIN_EXECUTIONS_FOR_CRITICAL;
  return {
    workflowId: workflow.id,
    workflowName: workflow.name,
    detector: 'silent-error',
    severity: everyTime ? 'critical' : 'warning',
    summary: `The tool "${nodeName}" failed in ${howOften(failures, inspected)}. The agent that called it received the error and the workflow reports success.`,
    evidence: {
      node: nodeName,
      agent: agents.join(', '),
      executionsWithError: failures,
      executionsInspected: inspected,
    },
  };
}

export const detectSilentErrors: Detector = ({ workflow, toolNodes, executionDetails }): Finding[] => {
  if (!workflow.active) {
    return [];
  }

  const failingSteps = new Map<string, number>();
  const failingTools = new Map<string, number>();
  let inspected = 0;

  for (const execution of executionDetails) {
    if (execution.status !== 'success') {
      continue;
    }
    inspected += 1;
    for (const [nodeName, runs] of readNodeRuns(execution)) {
      if (emitsError(runs)) {
        addOne(failingSteps, nodeName);
      }
      if (toolNodes.has(nodeName) && toolFailed(runs)) {
        addOne(failingTools, nodeName);
      }
    }
  }

  // A node that fits both rules keeps the finding it always had, so each node is reported once.
  const toolsOnly = new Map([...failingTools].filter(([nodeName]) => !failingSteps.has(nodeName)));

  return [
    ...mostOftenFirst(failingSteps).map(([nodeName, failures]) => failingStep(workflow, nodeName, failures, inspected)),
    ...mostOftenFirst(toolsOnly).map(([nodeName, failures]) =>
      failingTool(workflow, nodeName, toolNodes.get(nodeName) ?? [], failures, inspected),
    ),
  ];
};
