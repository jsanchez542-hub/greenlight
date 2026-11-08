import { describe, expect, it } from 'vitest';
import { toolNodesOf } from '../../src/n8n/connections.js';

const to = (node: string, type = 'ai_tool') => ({ node, type, index: 0 });

describe('toolNodesOf', () => {
  it('finds the nodes that are connected to an agent as tools, with the agent', () => {
    const tools = toolNodesOf({
      Webhook: { main: [[to('Agent', 'main')]] },
      Model: { ai_languageModel: [[to('Agent', 'ai_languageModel')]] },
      'Status tool': { ai_tool: [[to('Agent')]] },
    });

    expect([...tools]).toEqual([['Status tool', ['Agent']]]);
  });

  it('lists each agent a tool serves once, in the order of the connections', () => {
    const tools = toolNodesOf({
      Lookup: { ai_tool: [[to('Support agent'), to('Sales agent')], [to('Support agent')]] },
    });

    expect(tools.get('Lookup')).toEqual(['Support agent', 'Sales agent']);
  });

  it('does not take a node connected to nothing for a tool', () => {
    const tools = toolNodesOf({
      Empty: { ai_tool: [] },
      'Empty branch': { ai_tool: [[]] },
      'Null branch': { ai_tool: [null] },
    });

    expect(tools.size).toBe(0);
  });

  it.each([
    ['missing', undefined],
    ['null', null],
    ['text', 'text'],
    ['a number', 7],
    ['a list', [{ Tool: { ai_tool: [[to('Agent')]] } }]],
  ])('finds no tools when the connections are %s', (_shape, connections) => {
    expect(toolNodesOf(connections).size).toBe(0);
  });

  it('skips the entries that are not shaped like a connection and reads the others', () => {
    const tools = toolNodesOf({
      'Outputs as text': 'text',
      'Outputs as null': null,
      'Tool output as an object': { ai_tool: { 0: [to('Agent')] } },
      'Branch as text': { ai_tool: ['text'] },
      'Target as text': { ai_tool: [['Agent']] },
      'Target without a node': { ai_tool: [[{ type: 'ai_tool', index: 0 }]] },
      'Node that is not text': { ai_tool: [[{ node: 4 }]] },
      'Good tool': { ai_tool: [[to('Agent')]] },
    });

    expect([...tools]).toEqual([['Good tool', ['Agent']]]);
  });

  it('keeps names such as __proto__ as names and nothing more', () => {
    const connections: unknown = JSON.parse('{"__proto__":{"ai_tool":[[{"node":"constructor"}]]}}');

    const tools = toolNodesOf(connections);

    expect([...tools]).toEqual([['__proto__', ['constructor']]]);
    expect(({} as Record<string, unknown>)['ai_tool']).toBeUndefined();
  });

  it('reads only what the connections hold themselves', () => {
    const inherited = Object.create({ Tool: { ai_tool: [[to('Agent')]] } }) as unknown;

    expect(toolNodesOf(inherited).size).toBe(0);
  });
});
