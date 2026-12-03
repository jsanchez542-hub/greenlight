// The invented instance behind examples/synthetic-instance.mjs: eighteen workflows whose run
// histories are shaped so that every check has something to find, one of them an agent whose
// tool fails now and then. This file only describes the instance; whoever uses it decides how
// to answer requests with it.

const HOUR = 60 * 60 * 1000;

const clock = [{ name: 'Schedule', type: 'n8n-nodes-base.scheduleTrigger' }];
const webhook = [{ name: 'Webhook', type: 'n8n-nodes-base.webhook' }];

// A fixed jitter keeps the output identical between runs.
function jitter(index, spread) {
  return 1 + (((index * 7919) % 21) - 10) / 100 * spread;
}

// Support ticket triage is an agent with one tool. The nodes and the connections are the ones n8n
// keeps for such a workflow, and the runs of the tool below have the outline n8n gives them.
const triage = {
  nodes: [
    ...webhook,
    { name: 'Triage agent', type: '@n8n/n8n-nodes-langchain.agent' },
    { name: 'Chat model', type: '@n8n/n8n-nodes-langchain.lmChatOpenAi' },
    { name: 'Look up customer', type: 'n8n-nodes-base.httpRequestTool' },
  ],
  connections: {
    Webhook: { main: [[{ node: 'Triage agent', type: 'main', index: 0 }]] },
    'Chat model': { ai_languageModel: [[{ node: 'Triage agent', type: 'ai_languageModel', index: 0 }]] },
    'Look up customer': { ai_tool: [[{ node: 'Triage agent', type: 'ai_tool', index: 0 }]] },
  },
};

const lookupWorked = { executionStatus: 'success', data: { ai_tool: [[{ json: { plan: 'standard' } }]] } };

// n8n lets the agent read the error and go on, so the execution still ends as a success.
const lookupFailed = {
  executionStatus: 'error',
  error: { name: 'NodeApiError', message: 'The service was not able to process your request' },
  data: { ai_tool: [[{ json: { error: 'The service was not able to process your request' } }]] },
};

function triageRuns(execution, lookup) {
  return {
    Webhook: [{ data: { main: [[{ json: { receivedAt: execution.startedAt } }]] } }],
    'Chat model': [{ data: { ai_languageModel: [[{ json: { response: `${execution.id}-reply` } }]] } }],
    'Look up customer': [lookup],
    'Triage agent': [{ data: { main: [[{ json: { output: `${execution.id}-out` } }]] } }],
  };
}

function stepRuns(execution) {
  const failing = execution.workflowId === 'orders';
  const output = failing
    ? { error: 'Request failed with status code 401', description: 'API key revoked' }
    : { id: `${execution.id}-out` };
  return {
    Trigger: [{ data: { main: [[{ json: { receivedAt: execution.startedAt } }]] } }],
    [failing ? 'Send receipt' : 'Process']: [{ data: { main: [[{ json: output }]] } }],
  };
}

/**
 * The instance as it stands at `now`. Only the distance of each run from `now` matters, so the
 * same checks fire whatever the date is. `detailOf` is what the instance returns for one
 * execution when it is read with its data.
 */
export function instanceAt(now) {
  const base = now.getTime();

  function run(workflowId, index, startedAt, durationMs) {
    return {
      id: `${workflowId}-${index}`,
      workflowId,
      status: 'success',
      startedAt: new Date(startedAt).toISOString(),
      stoppedAt: new Date(startedAt + durationMs).toISOString(),
    };
  }

  function everyHour(workflowId, count, typicalMs, offsetHours = 0) {
    return Array.from({ length: count }, (_, index) =>
      run(workflowId, index, base - (index + offsetHours) * HOUR, typicalMs * jitter(index, 1)),
    );
  }

  function onDemand(workflowId, count, typicalMs, spanHours) {
    return Array.from({ length: count }, (_, index) => {
      const hoursAgo = ((index * 104729) % (spanHours * 100)) / 100;
      return run(workflowId, index, base - hoursAgo * HOUR, typicalMs * jitter(index, 2));
    });
  }

  // Inventory sync: 142 runs of about 1.2 s, then a day of runs at about 10.5 s.
  function inventorySync() {
    const baseline = [
      ...Array.from({ length: 70 }, (_, index) => 1000 + Math.round((index * 219) / 69)),
      1220,
      ...Array.from({ length: 63 }, (_, index) => 1225 + Math.round((index * 270) / 62)),
      ...Array.from({ length: 8 }, (_, index) => 1500 + index * 12),
    ];
    const recent = [
      ...Array.from({ length: 11 }, (_, index) => 10050 + index * 40),
      10500,
      ...Array.from({ length: 12 }, (_, index) => 10560 + index * 30),
    ];

    return [
      ...recent.map((ms, index) => run('inventory', index, base - index * HOUR, ms)),
      ...baseline.map((_, index) => {
        const ms = baseline[(index * 37) % baseline.length];
        return run('inventory', 24 + index, base - (25 + index) * HOUR, ms);
      }),
    ];
  }

  // Price monitor: hourly for a week, then its schedule was widened to once a day.
  function priceMonitor() {
    return [
      run('prices', 0, base - 2 * HOUR, 640),
      ...everyHour('prices', 168, 640, 25).map((execution, index) => ({
        ...execution,
        id: `prices-${index + 1}`,
      })),
    ];
  }

  const workflows = [
    { id: 'orders', name: 'Order confirmations', active: true, nodes: webhook },
    { id: 'inventory', name: 'Inventory sync', active: true, nodes: clock },
    { id: 'prices', name: 'Price monitor', active: true, nodes: clock },
    { id: 'leads', name: 'Lead enrichment', active: true, nodes: webhook },
    { id: 'invoices', name: 'Invoice export', active: true, nodes: clock },
    { id: 'standup', name: 'Standup reminder', active: true, nodes: clock },
    { id: 'crm', name: 'CRM contact sync', active: true, nodes: clock },
    { id: 'tickets', name: 'Support ticket triage', active: true, ...triage },
    { id: 'backup', name: 'Database backup', active: true, nodes: clock },
    { id: 'signup', name: 'Newsletter signup', active: true, nodes: webhook },
    { id: 'payments', name: 'Payment events', active: true, nodes: webhook },
    { id: 'bookings', name: 'Booking confirmations', active: true, nodes: webhook },
    { id: 'warehouse', name: 'Warehouse load', active: true, nodes: clock },
    { id: 'onboarding', name: 'Onboarding sequence', active: true, nodes: webhook },
    { id: 'social', name: 'Social post scheduler', active: false, nodes: clock },
    { id: 'survey', name: 'Survey responses', active: true, nodes: webhook },
    { id: 'legacy', name: 'Legacy import', active: false, nodes: webhook },
    { id: 'audit', name: 'Access audit', active: false, nodes: clock },
  ];

  const executions = {
    orders: onDemand('orders', 60, 2100, 72),
    inventory: inventorySync(),
    prices: priceMonitor(),
    leads: onDemand('leads', 40, 3400, 96),
    invoices: everyHour('invoices', 120, 5200),
    standup: everyHour('standup', 90, 450),
    crm: everyHour('crm', 150, 7800),
    tickets: onDemand('tickets', 80, 2600, 48),
    backup: everyHour('backup', 100, 41000),
    signup: onDemand('signup', 25, 900, 120),
    payments: onDemand('payments', 110, 1300, 72),
    bookings: onDemand('bookings', 35, 1800, 96),
    warehouse: everyHour('warehouse', 140, 26000, 9),
    onboarding: [],
    social: [],
    survey: [],
    legacy: [],
    audit: [],
  };

  // The tool of the triage agent failed in two of its five most recent runs.
  const latestTickets = [...executions.tickets].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
  const failedLookups = new Set([latestTickets[0].id, latestTickets[3].id]);

  function detailOf(execution) {
    const runData =
      execution.workflowId === 'tickets'
        ? triageRuns(execution, failedLookups.has(execution.id) ? lookupFailed : lookupWorked)
        : stepRuns(execution);
    return { ...execution, data: { resultData: { runData } } };
  }

  return { workflows, executions, detailOf };
}
