// A pretend chat model, and the service the tools of the agents call, for the test against a
// real n8n. The model answers the part of the OpenAI API that n8n uses: asked once, it calls the
// first tool it was offered; asked again with what the tool answered, it replies. Nothing here
// is a real model, no key is checked and nothing leaves this machine.

import { createServer } from 'node:http';

function madeUpArguments(schema) {
  const values = {};
  for (const [name, property] of Object.entries(schema?.properties ?? {})) {
    values[name] = property?.type === 'number' || property?.type === 'integer' ? 1 : property?.type === 'boolean' ? true : 'x';
  }
  return JSON.stringify(values);
}

function nextMessage(body) {
  const tools = body.tools ?? [];
  const toolAnswered = (body.messages ?? []).some((message) => message.role === 'tool');
  if (toolAnswered || tools.length === 0) {
    return { role: 'assistant', content: 'Done.' };
  }
  const tool = tools[0].function ?? tools[0];
  return {
    role: 'assistant',
    content: null,
    tool_calls: [{ id: 'call_1', type: 'function', function: { name: tool.name, arguments: madeUpArguments(tool.parameters) } }],
  };
}

function completion(body) {
  const message = nextMessage(body);
  const common = { id: 'chatcmpl-e2e', created: Math.floor(Date.now() / 1000), model: body.model ?? 'pretend' };
  const finish_reason = message.tool_calls === undefined ? 'stop' : 'tool_calls';
  if (body.stream !== true) {
    return {
      ...common,
      object: 'chat.completion',
      choices: [{ index: 0, message, finish_reason }],
      usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
    };
  }
  const delta =
    message.tool_calls === undefined ? message : { ...message, tool_calls: message.tool_calls.map((call) => ({ index: 0, ...call })) };
  return [
    { ...common, object: 'chat.completion.chunk', choices: [{ index: 0, delta, finish_reason: null }] },
    { ...common, object: 'chat.completion.chunk', choices: [{ index: 0, delta: {}, finish_reason }] },
  ];
}

function readJson(request) {
  return new Promise((done) => {
    const parts = [];
    request.on('data', (part) => parts.push(part));
    request.on('end', () => {
      try {
        done(JSON.parse(Buffer.concat(parts).toString('utf8')));
      } catch {
        done({});
      }
    });
  });
}

/**
 * Paths, all on this machine:
 *   /v1/...          a model that works
 *   /down/v1/...     a model that answers 500 to everything
 *   /tool/ok         a tool that works
 *   /tool/fail       a tool whose service is down
 *   /tool/flaky      a tool that fails every other time it is called
 *   /tool/document   a tool that works and answers with a document that has an "error" field
 *
 * @returns {Promise<{ url: string, close: () => Promise<void> }>}
 */
export async function startPretendModel() {
  let flakyCalls = 0;

  const server = createServer(async (request, response) => {
    const send = (status, body) => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(body));
    };
    const path = (request.url ?? '').split('?')[0];

    if (path === '/tool/ok') {
      send(200, { status: 'fine' });
    } else if (path === '/tool/fail') {
      send(500, { message: 'the service behind the tool is down' });
    } else if (path === '/tool/flaky') {
      flakyCalls += 1;
      send(flakyCalls % 2 === 1 ? 500 : 200, flakyCalls % 2 === 1 ? { message: 'the service behind the tool is down' } : { status: 'fine' });
    } else if (path === '/tool/document') {
      send(200, { error: { name: 'NotFound', message: 'no such record' }, id: 7 });
    } else if (path.startsWith('/down/')) {
      send(500, { error: { message: 'The server had an error while processing your request.', type: 'server_error' } });
    } else if (request.method === 'GET' && path === '/v1/models') {
      send(200, { object: 'list', data: [{ id: 'pretend', object: 'model' }] });
    } else if (request.method === 'POST' && path === '/v1/chat/completions') {
      const answer = completion(await readJson(request));
      if (Array.isArray(answer)) {
        response.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
        response.end(`${answer.map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join('')}data: [DONE]\n\n`);
      } else {
        send(200, answer);
      }
    } else {
      send(404, { error: { message: 'The pretend model does not answer this.' } });
    }
  });

  await new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(0, '127.0.0.1', done);
  });

  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () =>
      new Promise((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}
