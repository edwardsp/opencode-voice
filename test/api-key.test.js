import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import { createApiKeyResolver } from "../lib/api-key.js";

test("reads the key from the configured environment variable", async () => {
  process.env.TEST_RESOLVER_KEY = "env-secret";
  try {
    assert.equal(await createApiKeyResolver({ env: "TEST_RESOLVER_KEY" })(), "env-secret");
  } finally {
    delete process.env.TEST_RESOLVER_KEY;
  }
});

test("returns null when no source is configured", async () => {
  assert.equal(await createApiKeyResolver()(), null);
});

test("runs the command once and reuses its token until the cache expires", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "api-key-"));
  const counter = path.join(dir, "calls");
  const command = `echo x >> "${counter}"; echo command-token`;
  try {
    const cached = createApiKeyResolver({ env: "UNUSED", command });
    assert.equal(await cached(), "command-token");
    assert.equal(await cached(), "command-token");
    assert.equal(fs.readFileSync(counter, "utf8").trim().split("\n").length, 1);

    const expired = createApiKeyResolver({ command, ttlMs: 0 });
    await expired();
    await expired();
    assert.equal(fs.readFileSync(counter, "utf8").trim().split("\n").length, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("logs and returns null when the command fails", async () => {
  const logs = [];
  const resolve = createApiKeyResolver(
    { command: "echo 'Please run az login' >&2; exit 1" },
    { log: (scope, message, level) => logs.push({ scope, message, level }) },
  );
  assert.equal(await resolve(), null);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].level, "error");
});
