import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const web = path.resolve(import.meta.dirname, '..');

describe('the telemetry of Next', () => {
  it('is off when a script starts Next, even where the computer has it on', () => {
    const status = spawnSync(process.execPath, ['scripts/run-next.mjs', 'telemetry', 'status'], {
      cwd: web,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '', NO_COLOR: '1' },
      encoding: 'utf8',
    });

    expect(status.stdout).toContain('Status: Disabled');
  });

  it('cannot come back through a script that starts Next on its own', () => {
    const { scripts } = JSON.parse(readFileSync(path.join(web, 'package.json'), 'utf8')) as { scripts: Record<string, string> };
    const startsNextDirectly = Object.values(scripts).filter((command) => /(^|[\s&])next\s/.test(command));

    expect(startsNextDirectly).toEqual([]);
    expect(readFileSync(path.join(web, 'scripts/build-demo.mjs'), 'utf8')).not.toContain('next/dist/bin');
  });
});
