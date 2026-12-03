# Test against a real n8n

The unit tests answer with invented data. This test starts a real n8n, puts twelve workflows on it,
runs them, installs the packaged program in an empty folder and scans the instance with a key that
can only read.

| Workflow | What it does | What a scan has to say |
| --- | --- | --- |
| E2E silent failure | A step that fails every time, set to continue with its regular output | a critical silent error on that step |
| E2E error output, not connected | The same step, set to continue using its error output, which leads nowhere | a critical silent error on that step |
| E2E error output, connected | The same, with the error output connected to a step that handles it | a critical silent error as well: the scan reads what a node produced, not what the rest of the workflow does with it |
| E2E healthy | A step that works | nothing, and the workflow is healthy |
| E2E never run | Switched on and never called | no history, so nothing is judged |
| E2E agent, its tool always fails | An agent whose tool calls a service that is down. n8n hands the error to the agent and the run ends as a success | a critical silent error on the tool, with the agent among the evidence |
| E2E agent, its tool fails every other time | The same, with a service that fails half the time | a warning on the tool |
| E2E agent, the workflow it calls fails | An agent whose tool is another workflow, which stops with an error | a critical silent error on the tool |
| E2E workflow that an agent calls | The workflow that agent calls. n8n reports its runs as failed by itself | nothing, and the workflow is healthy |
| E2E agent, its tool answers with an error field | A tool that works and answers with a document that has a field called "error" | nothing: that is an answer, not a failure |
| E2E agent, healthy | An agent whose tool works | nothing, and the workflow is healthy |
| E2E agent, its model is down | An agent set to continue when it fails, with a model that answers 500 | a critical silent error on the agent, and only that one |

The agents talk to a pretend model (`model.mjs`) that runs on this machine for as long as the test
does. Asked once, it calls the tool; asked again with what the tool answered, it replies. No real
model is called and no key of one is needed. The same server is the service behind the tools.

The test also checks what the scan relies on from the API: the list of workflows, the type of each
node, the runs with their status and times, what each node produced in a run and, for an agent, the
connection that says which node is its tool and the run of that tool. These are what could change
between versions of n8n, which is why the test runs on more than one.

The checks that depend on the passing of time (drift, silence and frequency drop) are not part of
this test, because a fresh instance has no history to judge. They are covered by the unit tests
with invented histories, and by the synthetic instance in `examples/`.

## Running it

The CI does this for each version listed in `.github/workflows/e2e.yml`. To do it by hand you need
the package and an n8n that can reach this machine at `127.0.0.1`, because that is where the
pretend model listens. On Linux a container can share the network of the machine:

```bash
npm ci
npm run build
node scripts/check-package.mjs --out /tmp/greenlight-package

docker run --detach --name n8n --network host --env N8N_LISTEN_ADDRESS=127.0.0.1 \
  --env N8N_DIAGNOSTICS_ENABLED=false --env N8N_SECURE_COOKIE=false n8nio/n8n:2.45.7

node e2e/run.mjs --url http://127.0.0.1:5678 --package /tmp/greenlight-package/greenlight-n8n-*.tgz --n8n 2.45.7
docker rm --force n8n
```

On another system, an n8n installed with npm and started with the same variables does the same.

The test creates a user, two keys, two credentials and the workflows on the instance it is given,
so it refuses any address that is not on this machine (`guard.mjs`). Use an instance you can throw
away, never one that has your workflows in it.
