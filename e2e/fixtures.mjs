// The workflows that are put on a real n8n to see what a scan finds. Each one is as small as it
// can be and does one thing, and says what GreenLight is expected to make of it once it has run.
//
// They only ever live on the throwaway instance of the test: nothing here is, or comes from, a
// real workflow.

const WEBHOOK_VERSION = 2;

function webhook(path) {
  return {
    id: `webhook-${path}`,
    name: 'Webhook',
    type: 'n8n-nodes-base.webhook',
    typeVersion: WEBHOOK_VERSION,
    position: [0, 0],
    parameters: { httpMethod: 'POST', path, responseMode: 'onReceived', options: {} },
  };
}

function setStep(id, name, position) {
  return {
    id,
    name,
    type: 'n8n-nodes-base.set',
    typeVersion: 3.4,
    position,
    parameters: {
      assignments: { assignments: [{ id: `${id}-assignment`, name: 'done', value: true, type: 'boolean' }] },
      options: {},
    },
  };
}

// A request to a port where nothing listens, so it fails every time and straight away.
function failingStep(id, name, onError) {
  return {
    id,
    name,
    type: 'n8n-nodes-base.httpRequest',
    typeVersion: 4.2,
    position: [260, 0],
    onError,
    parameters: { method: 'GET', url: 'http://127.0.0.1:9/unreachable', options: { timeout: 3000 } },
  };
}

function connect(from, outputs) {
  return { [from.name]: { main: outputs.map((targets) => targets.map((node) => ({ node: node.name, type: 'main', index: 0 }))) } };
}

const silentTrigger = webhook('greenlight-e2e-silent');
const outputTrigger = webhook('greenlight-e2e-error-output');
const routedTrigger = webhook('greenlight-e2e-routed');
const healthyTrigger = webhook('greenlight-e2e-healthy');
const idleTrigger = webhook('greenlight-e2e-idle');

// "Continue (regular output)": the error travels on as an ordinary item of the only output.
const sendReceipt = failingStep('send-receipt', 'Send receipt', 'continueRegularOutput');
// "Continue (using error output)": the error leaves by a second output of its own. Here that
// output is connected to nothing, so the error goes nowhere.
const chargeCard = failingStep('charge-card', 'Charge card', 'continueErrorOutput');
// The same, with the error output connected to a step that handles it.
const refundCard = failingStep('refund-card', 'Refund card', 'continueErrorOutput');
const handleError = setStep('handle-error', 'Handle error', [520, 120]);

const healthyStep = setStep('healthy-step', 'Mark as done', [260, 0]);
const idleStep = setStep('idle-step', 'Mark as done', [260, 0]);

const settings = { executionOrder: 'v1' };

/**
 * `calls` is how many times the webhook is called after the workflow is switched on.
 * `expect` is what a scan has to report for it.
 */
export const fixtures = [
  {
    key: 'silent',
    calls: 6,
    workflow: {
      name: 'E2E silent failure',
      nodes: [silentTrigger, sendReceipt],
      connections: connect(silentTrigger, [[sendReceipt]]),
      settings,
    },
    expect: { health: 'critical', trigger: 'event', finding: { detector: 'silent-error', severity: 'critical', node: 'Send receipt' } },
  },
  {
    key: 'errorOutput',
    calls: 6,
    workflow: {
      name: 'E2E error output, not connected',
      nodes: [outputTrigger, chargeCard],
      connections: connect(outputTrigger, [[chargeCard]]),
      settings,
    },
    expect: { health: 'critical', trigger: 'event', finding: { detector: 'silent-error', severity: 'critical', node: 'Charge card' } },
  },
  {
    key: 'routed',
    calls: 6,
    workflow: {
      name: 'E2E error output, connected',
      nodes: [routedTrigger, refundCard, handleError],
      connections: { ...connect(routedTrigger, [[refundCard]]), ...connect(refundCard, [[], [handleError]]) },
      settings,
    },
    expect: { health: 'critical', trigger: 'event', finding: { detector: 'silent-error', severity: 'critical', node: 'Refund card' } },
  },
  {
    key: 'healthy',
    calls: 6,
    workflow: {
      name: 'E2E healthy',
      nodes: [healthyTrigger, healthyStep],
      connections: connect(healthyTrigger, [[healthyStep]]),
      settings,
    },
    expect: { health: 'healthy', trigger: 'event', finding: null },
  },
  {
    key: 'idle',
    calls: 0,
    workflow: {
      name: 'E2E never run',
      nodes: [idleTrigger, idleStep],
      connections: connect(idleTrigger, [[idleStep]]),
      settings,
    },
    expect: { health: 'no-runs', trigger: 'event', finding: null },
  },
];

// Agents. Each has a model and one tool, and n8n lets it go on when the tool fails, so the run
// ends as a success whatever the tool did.

const agentNode = (onError) => ({
  id: 'agent',
  name: 'Agent',
  type: '@n8n/n8n-nodes-langchain.agent',
  typeVersion: 3,
  position: [260, 0],
  ...(onError === undefined ? {} : { onError }),
  parameters: { promptType: 'define', text: 'Use the tool and tell me what it says.', options: {} },
});

// Version 1.2 asks the model the way the pretend one answers, and no retries keeps a model that
// is down from holding the test up.
const modelNode = (credential) => ({
  id: 'model',
  name: 'Model',
  type: '@n8n/n8n-nodes-langchain.lmChatOpenAi',
  typeVersion: 1.2,
  position: [160, 220],
  parameters: { model: { __rl: true, mode: 'id', value: 'pretend' }, options: { maxRetries: 0 } },
  credentials: { openAiApi: credential },
});

const requestTool = (name, url) => ({
  id: 'tool',
  name,
  type: 'n8n-nodes-base.httpRequestTool',
  typeVersion: 4.2,
  position: [360, 220],
  parameters: { method: 'GET', url, authentication: 'none', options: {} },
});

const workflowTool = (name, workflowId) => ({
  id: 'tool',
  name,
  type: '@n8n/n8n-nodes-langchain.toolWorkflow',
  typeVersion: 2.2,
  position: [360, 220],
  parameters: {
    description: 'Looks up an order.',
    source: 'database',
    workflowId: { __rl: true, mode: 'id', value: workflowId },
    workflowInputs: { mappingMode: 'defineBelow', value: {}, matchingColumns: [], schema: [], attemptToConvertTypes: false, convertFieldsToString: false },
  },
});

function agentWorkflow(name, path, { credential, tool, onError }) {
  const trigger = webhook(path);
  const agent = agentNode(onError);
  const model = modelNode(credential);
  return {
    name,
    nodes: [trigger, agent, model, tool],
    connections: {
      ...connect(trigger, [[agent]]),
      [model.name]: { ai_languageModel: [[{ node: agent.name, type: 'ai_languageModel', index: 0 }]] },
      [tool.name]: { ai_tool: [[{ node: agent.name, type: 'ai_tool', index: 0 }]] },
    },
    settings,
  };
}

const calledTrigger = {
  id: 'called',
  name: 'When an agent calls it',
  type: 'n8n-nodes-base.executeWorkflowTrigger',
  typeVersion: 1.1,
  position: [0, 0],
  parameters: { inputSource: 'passthrough' },
};
const calledStep = {
  id: 'called-step',
  name: 'Fail on purpose',
  type: 'n8n-nodes-base.stopAndError',
  typeVersion: 1,
  position: [260, 0],
  parameters: { errorType: 'errorMessage', errorMessage: 'the order could not be looked up' },
};

/**
 * A workflow that an agent uses as a tool, and that always fails. n8n reports its own runs as
 * failed, which is not something to find: what has to be found is the agent that called it and
 * went on. It has to be on the instance before the agent that names it.
 */
export const calledWorkflow = {
  key: 'calledByAnAgent',
  calls: 0,
  workflow: {
    name: 'E2E workflow that an agent calls',
    nodes: [calledTrigger, calledStep],
    connections: connect(calledTrigger, [[calledStep]]),
    settings,
  },
  expect: { health: 'healthy', trigger: 'event', finding: null },
};

/**
 * The agents can only be written once the instance holds what they point to.
 *
 * @param {{ pretend: string, credentials: { working: { id: string, name: string }, down: { id: string, name: string } }, calledWorkflowId: string }} instance
 *   `pretend` is the address of the pretend model, which also serves what the tools call.
 */
export function agentFixtures({ pretend, credentials, calledWorkflowId }) {
  const working = credentials.working;
  const toolFinding = (severity, node) => ({ detector: 'silent-error', severity, node, agent: 'Agent' });

  return [
    {
      key: 'agentToolDown',
      calls: 6,
      workflow: agentWorkflow('E2E agent, its tool always fails', 'greenlight-e2e-agent-tool-down', {
        credential: working,
        tool: requestTool('Check stock', `${pretend}/tool/fail`),
      }),
      expect: { health: 'critical', trigger: 'event', finding: toolFinding('critical', 'Check stock') },
    },
    {
      key: 'agentToolFlaky',
      calls: 6,
      workflow: agentWorkflow('E2E agent, its tool fails every other time', 'greenlight-e2e-agent-tool-flaky', {
        credential: working,
        tool: requestTool('Check price', `${pretend}/tool/flaky`),
      }),
      expect: { health: 'warning', trigger: 'event', finding: toolFinding('warning', 'Check price') },
    },
    {
      key: 'agentCallsWorkflow',
      calls: 6,
      workflow: agentWorkflow('E2E agent, the workflow it calls fails', 'greenlight-e2e-agent-calls-workflow', {
        credential: working,
        tool: workflowTool('Look up order', calledWorkflowId),
      }),
      expect: { health: 'critical', trigger: 'event', finding: toolFinding('critical', 'Look up order') },
    },
    {
      // The tool works and answers with a document that has an "error" field of its own.
      key: 'agentToolDocument',
      calls: 6,
      workflow: agentWorkflow('E2E agent, its tool answers with an error field', 'greenlight-e2e-agent-tool-document', {
        credential: working,
        tool: requestTool('Find record', `${pretend}/tool/document`),
      }),
      expect: { health: 'healthy', trigger: 'event', finding: null },
    },
    {
      key: 'agentHealthy',
      calls: 6,
      workflow: agentWorkflow('E2E agent, healthy', 'greenlight-e2e-agent-healthy', {
        credential: working,
        tool: requestTool('Check status', `${pretend}/tool/ok`),
      }),
      expect: { health: 'healthy', trigger: 'event', finding: null },
    },
    {
      // The model is down and the agent is told to continue: the error leaves by the output of
      // the agent, which is the failing step that was already found before agents were read.
      key: 'agentModelDown',
      calls: 6,
      workflow: agentWorkflow('E2E agent, its model is down', 'greenlight-e2e-agent-model-down', {
        credential: credentials.down,
        tool: requestTool('Check status', `${pretend}/tool/ok`),
        onError: 'continueRegularOutput',
      }),
      expect: { health: 'critical', trigger: 'event', finding: { detector: 'silent-error', severity: 'critical', node: 'Agent' } },
    },
  ];
}
