import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

export const EDA_BIN = process.env.FORGE_EDA_BIN || 'lceda-pro';

// 所有 CLI 调用都返回统一的 JSON 信封：{ ok, value, error, logs, durationMs }
export async function runEda(args, timeout = 120000) {
  const { stdout } = await run(EDA_BIN, args, { timeout, maxBuffer: 32 * 1024 * 1024 });
  const text = stdout.trim();
  const start = text.indexOf('{');
  if (start < 0) throw new Error(`EDA CLI 未返回 JSON：${text.slice(0, 200)}`);
  return JSON.parse(text.slice(start));
}
