// #1231 follow-up: the other provider clients used to import `mapAiSdkError`
// from `openai-sdk-client.ts`, which pulled `@ai-sdk/openai` into every
// provider's load. Lazy loading only skips unused SDKs while the client
// modules stay independent.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../../llm-sdk/', import.meta.url));
const read = (name: string) => readFileSync(dir + name, 'utf8');

describe('provider client modules stay independent (#1231 follow-up)', () => {
  for (const file of ['anthropic-sdk-client.ts', 'openai-compat-sdk-client.ts', 'openai-codex-sdk-client.ts']) {
    it(`${file} uses the shared error mapper, not openai-sdk-client`, () => {
      const src = read(file);
      expect(src).toMatch(/from '\.\/ai-sdk-error'/);
      expect(src).not.toMatch(/from '\.\/openai-sdk-client'/);
    });
  }
});
