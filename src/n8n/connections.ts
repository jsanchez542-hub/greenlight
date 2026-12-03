import { isRecord } from './shape.js';

/**
 * The nodes that are tools of an agent, each with the agents it serves, read from the
 * `connections` of a workflow. The instance wrote them, so whatever does not look like a
 * connection is skipped, and a workflow whose connections cannot be read has no tools.
 */
export function toolNodesOf(connections: unknown): Map<string, string[]> {
  const tools = new Map<string, string[]>();
  if (!isRecord(connections)) {
    return tools;
  }
  for (const [toolName, outputs] of Object.entries(connections)) {
    const toolOutput = isRecord(outputs) ? outputs['ai_tool'] : undefined;
    if (!Array.isArray(toolOutput)) {
      continue;
    }
    const agents: string[] = [];
    for (const branch of toolOutput) {
      if (!Array.isArray(branch)) {
        continue;
      }
      for (const target of branch) {
        const agent = isRecord(target) ? target['node'] : undefined;
        if (typeof agent === 'string' && !agents.includes(agent)) {
          agents.push(agent);
        }
      }
    }
    if (agents.length > 0) {
      tools.set(toolName, agents);
    }
  }
  return tools;
}
