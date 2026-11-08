export interface Workflow {
  id: string;
  name: string;
  active: boolean;
}

/** Its nodes and connections are unchecked, like everything the instance sends. */
export interface WorkflowDetail extends Workflow {
  /** `runsOnAClock` is the way to read them. */
  nodes?: unknown;
  /** `toolNodesOf` is the way to read them. */
  connections?: unknown;
}

export type ExecutionStatus =
  | 'success'
  | 'error'
  | 'running'
  | 'waiting'
  | 'canceled'
  | 'crashed'
  | 'new';

export interface Execution {
  id: string;
  workflowId: string;
  status: ExecutionStatus;
  startedAt: string;
  stoppedAt: string | null;
}

export interface ExecutionDetail extends Execution {
  /** Unchecked, like everything the instance sends: `readNodeRuns` is the way to read it. */
  data?: unknown;
}
