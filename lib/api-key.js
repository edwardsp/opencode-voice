// Bearer credential for OpenAI-compatible endpoints: a key from an environment
// variable, or a short-lived token printed by a command (cached between requests).

import { exec } from "node:child_process";
import { promisify } from "node:util";

const execAsync = promisify(exec);
const COMMAND_TTL_MS = 10 * 60 * 1000;

/**
 * @param {{ env?: string | null, command?: string | null, ttlMs?: number }} [source]
 * @param {{ log?: (scope: string, message: string, level?: string) => void }} [logger]
 * @returns {() => Promise<string | null>}
 */
export function createApiKeyResolver(source, logger) {
  const { env, command, ttlMs = COMMAND_TTL_MS } = source ?? {};
  let cached = null;
  let expiresAt = 0;

  return async function resolveApiKey() {
    if (!command) return env ? process.env[env] || null : null;
    if (cached && Date.now() < expiresAt) return cached;
    try {
      const { stdout } = await execAsync(command, { timeout: 30000 });
      const token = stdout.trim();
      if (!token) throw new Error("command printed no output");
      cached = token;
      expiresAt = Date.now() + ttlMs;
      return token;
    } catch (err) {
      logger?.log?.("auth", `apiKeyCommand failed: ${err.message.split("\n")[0]}`, "error");
      return null;
    }
  };
}
