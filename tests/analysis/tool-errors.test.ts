import { describe, expect, it } from 'vitest';
import { analyseWorkflow } from '../../src/analysis/analyse.js';
import { detectSilentErrors } from '../../src/analysis/detectors/silent-error.js';
import { defaultAnalysisOptions, type DetectorInput } from '../../src/analysis/types.js';
import type { ExecutionDetail, ExecutionStatus, Workflow } from '../../src/n8n/types.js';

const NOW = new Date('2026-01-10T12:00:00.000Z');
const workflow: Workflow = { id: 'wf-support', name: 'Support desk', active: true };
const TOOL = 'Check stock';
const AGENT = 'Support agent';

// The runs below have the outline n8n 2.43.7 and 2.45.7 gave them on a test instance, cut down
// to what matters. The names and the texts are made up.
const worked = { executionStatus: 'success', data: { ai_tool: [[{ json: { status: 'fine' } }]] } };

const failed = {
  executionStatus: 'error',
  error: { name: 'NodeApiError', message: 'The service was not able to process your request' },
  data: { ai_tool: [[{ json: { error: 'The service was not able to process your request' } }]] },
};

/** The tool was told to continue on a failure: its run says success and only its output tells. */
const failedAndWentOn = {
  executionStatus: 'success',
  data: {
    ai_tool: [
      [
        {
          json: {
            error: {
              message: '500 - "{\\"error\\":\\"the backend of the tool broke\\"}"',
              name: 'AxiosError',
              stack: 'AxiosError: Request failed with status code 500\n    at settle',
              code: 'ERR_BAD_RESPONSE',
              status: 500,
            },
          },
          pairedItem: { item: 0 },
        },
      ],
    ],
  },
};

const answering = (json: unknown) => ({ executionStatus: 'success', data: { ai_tool: [[{ json }]] } });

const agentAnswered = { executionStatus: 'success', data: { main: [[{ json: { output: 'Done.' } }]] } };
const modelAnswered = { executionStatus: 'success', data: { ai_languageModel: [[{ json: { response: 'ok' } }]] } };

let executions = 0;

function execution(runData: Record<string, unknown[]>, status: ExecutionStatus = 'success'): ExecutionDetail {
  executions += 1;
  return {
    id: `e-${executions}`,
    workflowId: workflow.id,
    status,
    startedAt: NOW.toISOString(),
    stoppedAt: NOW.toISOString(),
    data: { resultData: { runData } },
  };
}

function agentCalling(...toolRuns: unknown[]): ExecutionDetail {
  return execution({ Model: [modelAnswered, modelAnswered], [TOOL]: toolRuns, [AGENT]: [agentAnswered] });
}

function input(overrides: Partial<DetectorInput> = {}): DetectorInput {
  return {
    workflow,
    runsOnAClock: false,
    toolNodes: new Map([[TOOL, [AGENT]]]),
    executions: [],
    executionDetails: [],
    now: NOW,
    options: defaultAnalysisOptions,
    ...overrides,
  };
}

describe('a tool of an agent that fails while the execution reports success', () => {
  it('is reported with the tool, the agent and the counts', () => {
    const findings = detectSilentErrors(input({ executionDetails: [agentCalling(failed)] }));

    expect(findings).toEqual([
      {
        workflowId: workflow.id,
        workflowName: workflow.name,
        detector: 'silent-error',
        severity: 'warning',
        summary:
          'The tool "Check stock" failed in the last successful execution. The agent that called it received the error and the workflow reports success.',
        evidence: { node: TOOL, agent: AGENT, executionsWithError: 1, executionsInspected: 1 },
      },
    ]);
  });

  it('says in how many of the executions it looked at the tool failed', () => {
    const findings = detectSilentErrors(
      input({ executionDetails: [agentCalling(failed), agentCalling(worked), agentCalling(failed)] }),
    );

    expect(findings[0]?.summary).toBe(
      'The tool "Check stock" failed in 2 of the last 3 successful executions. The agent that called it received the error and the workflow reports success.',
    );
  });

  it('is reported when it was told to continue and only its output says that it failed', () => {
    const findings = detectSilentErrors(input({ executionDetails: [agentCalling(failedAndWentOn)] }));

    expect(findings.map((finding) => finding.evidence['node'])).toEqual([TOOL]);
  });

  it.each([
    ['an error and no status', { error: { name: 'NodeOperationError', message: 'broke' } }],
    ['a status of error and nothing else', { executionStatus: 'error' }],
  ])('is reported when its run carries %s', (_what, run) => {
    expect(detectSilentErrors(input({ executionDetails: [agentCalling(run)] }))).toHaveLength(1);
  });

  it('counts an execution once however many times the tool failed in it', () => {
    const findings = detectSilentErrors(
      input({ executionDetails: [agentCalling(failed, failedAndWentOn, failed), agentCalling(worked)] }),
    );

    expect(findings[0]?.evidence).toMatchObject({ executionsWithError: 1, executionsInspected: 2 });
  });

  it('counts an execution in which the tool failed once and then worked', () => {
    const findings = detectSilentErrors(input({ executionDetails: [agentCalling(failed, worked)] }));

    expect(findings[0]?.evidence).toMatchObject({ executionsWithError: 1, executionsInspected: 1 });
  });

  it('names every agent the tool works for', () => {
    const shared = new Map([[TOOL, [AGENT, 'Sales agent']]]);

    const findings = detectSilentErrors(input({ toolNodes: shared, executionDetails: [agentCalling(failed)] }));

    expect(findings[0]?.evidence['agent']).toBe('Support agent, Sales agent');
  });

  it('tells two failing tools of the same workflow apart', () => {
    const twoTools = new Map([
      [TOOL, [AGENT]],
      ['Look up order', [AGENT]],
    ]);
    const both = execution({ [TOOL]: [failed], 'Look up order': [failed], [AGENT]: [agentAnswered] });
    const one = execution({ [TOOL]: [worked], 'Look up order': [failed], [AGENT]: [agentAnswered] });

    const findings = detectSilentErrors(input({ toolNodes: twoTools, executionDetails: [both, one] }));

    expect(findings.map((finding) => [finding.evidence['node'], finding.evidence['executionsWithError']])).toEqual([
      ['Look up order', 2],
      [TOOL, 1],
    ]);
  });
});

describe('what is not taken for a failure of a tool', () => {
  it('a tool that worked', () => {
    expect(detectSilentErrors(input({ executionDetails: [agentCalling(worked)] }))).toEqual([]);
  });

  // A tool can answer with a document of its own that has a field called "error". It did what it
  // was asked to do, so only the outline n8n itself writes for a failure counts.
  it.each([
    ['text', { error: 'not found', id: 7 }],
    ['nothing', { error: null, id: 7 }],
    ['a name and a message', { error: { name: 'NotFound', message: 'no such record' }, id: 7 }],
    ['a name and a message and no other field', { error: { name: 'NotFound', message: 'no such record' } }],
    [
      'everything n8n writes, next to other fields',
      { error: { name: 'NotFound', message: 'no such record', stack: 'NotFound: no such record' }, id: 7 },
    ],
    ['text and no other field', { error: 'no such record' }],
  ])('an answer whose "error" field holds %s', (_what, json) => {
    expect(detectSilentErrors(input({ executionDetails: [agentCalling(answering(json))] }))).toEqual([]);
  });

  it('a node that is not a tool, such as the model, whatever its run says', () => {
    const modelFailed = { executionStatus: 'error', error: { name: 'NodeOperationError', message: '529 Overloaded' } };
    const detail = execution({ Model: [modelFailed], [TOOL]: [worked], [AGENT]: [agentAnswered] });

    expect(detectSilentErrors(input({ executionDetails: [detail] }))).toEqual([]);
  });

  it('a tool of an execution that n8n already reported as failed', () => {
    const stopped = execution({ [TOOL]: [failed] }, 'error');

    expect(detectSilentErrors(input({ executionDetails: [stopped] }))).toEqual([]);
  });

  it('a tool of a workflow that was switched off on purpose', () => {
    const findings = detectSilentErrors(
      input({ workflow: { ...workflow, active: false }, executionDetails: [agentCalling(failed)] }),
    );

    expect(findings).toEqual([]);
  });

  it('a node of a workflow whose connections could not be read, so nothing says it is a tool', () => {
    const findings = detectSilentErrors(input({ toolNodes: new Map(), executionDetails: [agentCalling(failed)] }));

    expect(findings).toEqual([]);
  });
});

describe('how serious a failing tool is', () => {
  it.each([
    [1, 1, 'warning'],
    [2, 2, 'warning'],
    [3, 3, 'critical'],
    [2, 5, 'warning'],
    [4, 5, 'warning'],
    [5, 5, 'critical'],
  ])('failing in %i of %i executions is a %s', (failures, inspected, severity) => {
    const details = Array.from({ length: inspected }, (_, index) => agentCalling(index < failures ? failed : worked));

    const findings = detectSilentErrors(input({ executionDetails: details }));

    expect(findings.map((finding) => finding.severity)).toEqual([severity]);
    expect(findings[0]?.evidence).toMatchObject({ executionsWithError: failures, executionsInspected: inspected });
  });
});

describe('a failing tool next to what was already reported', () => {
  const modelFailed = { executionStatus: 'error', error: { name: 'NodeOperationError', message: '529 Overloaded' } };
  const agentWentOn = { executionStatus: 'success', data: { main: [[{ json: { error: '529 Overloaded' } }]] } };

  it('still reports once, as a failing step, an agent that went on after its model failed', () => {
    const detail = execution({ Model: [modelFailed], [AGENT]: [agentWentOn] });

    const findings = detectSilentErrors(input({ executionDetails: [detail] }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('critical');
    expect(findings[0]?.evidence).toEqual({ node: AGENT, executionsWithError: 1, executionsInspected: 1 });
  });

  it('gives a node that fits both rules the finding it had before, and only that one', () => {
    const both = { ...failed, data: { ...failed.data, main: [[{ json: { error: 'broke' } }]] } };

    const findings = detectSilentErrors(input({ executionDetails: [agentCalling(both)] }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('critical');
    expect(findings[0]?.evidence).toEqual({ node: TOOL, executionsWithError: 1, executionsInspected: 1 });
  });

  it('comes after the critical findings of the same workflow', () => {
    const detail = execution({ Model: [modelFailed], [TOOL]: [failed], [AGENT]: [agentWentOn] });

    const findings = analyseWorkflow(input({ executionDetails: [detail] }));

    expect(findings.map((finding) => [finding.severity, finding.evidence['node']])).toEqual([
      ['critical', AGENT],
      ['warning', TOOL],
    ]);
  });
});
