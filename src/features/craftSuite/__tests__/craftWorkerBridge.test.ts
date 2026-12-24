import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';

const WORKER_PATH = path.resolve(process.cwd(), 'cloudflare/worker.js');

describe('cloudflare/worker.js Craft Suite Tier B bridge contracts', () => {
  const source = fs.readFileSync(WORKER_PATH, 'utf8');

  it('defines bridge script path and opt-in HTMLRewriter guard', () => {
    expect(source).toContain('const NL_CRAFT_BRIDGE_SCRIPT_PATH = "/craft-assets/_bridge/nl-craft-bridge.js";');
    expect(source).toContain('String(env?.CRAFT_BRIDGE_ENABLED || "") === "1"');
    expect(source).toContain('reqUrl.searchParams.get("nl_bridge") === "1"');
    expect(source).toContain('outHeaders.delete("Content-Length");');
    expect(source).toContain('outHeaders.delete("ETag");');
  });

  it('emits syntactically valid JavaScript for NL_CRAFT_BRIDGE_SCRIPT_BODY', () => {
    const match = source.match(/const NL_CRAFT_BRIDGE_SCRIPT_BODY = `([\s\S]*?)`;/);
    expect(match).not.toBeNull();
    const emittedScript = new Function(`return \`${match![1]}\`;`)() as string;
    expect(() => new vm.Script(emittedScript)).not.toThrow();
    expect(emittedScript).toContain('nl-craft:ready');
    expect(emittedScript).toContain('nl-craft:import-ack');
  });
});
