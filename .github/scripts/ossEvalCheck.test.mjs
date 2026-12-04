// ossEvalCheck.mjs の precheck と gate を、npm レジストリにつながずに検査する。
// 実行: node --test .github/scripts/ossEvalCheck.test.mjs

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

// ランナーに同梱の Node（setup-node なし）でも動くよう、import.meta.dirname は使わない。
const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "ossEvalCheck.mjs");
const DAY_MS = 24 * 60 * 60 * 1000;

// npm レジストリの応答を、環境変数 MOCK_PACKUMENT の JSON に差し替える。
const MOCK_FETCH = `
globalThis.fetch = async () => ({
  ok: true,
  status: 200,
  json: async () => JSON.parse(process.env.MOCK_PACKUMENT),
});
`;

let root;
let mockUrl;

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value)}\n`);
}

// 試作のディレクトリを作る。installed は node_modules/<候補>/package.json の内容。
function makeCandidate(name, { pkg = {}, workspace = "minimumReleaseAge: 4320\n", lockfile = true, installed } = {}) {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  writeJson(join(dir, "package.json"), {
    name: `oss-eval-${name}`,
    private: true,
    ossEval: { slot: "diff-source", candidate: "diff" },
    scripts: { build: "vite build", test: "vitest run" },
    dependencies: { diff: "8.0.2" },
    ...pkg,
  });
  if (workspace !== null) writeFileSync(join(dir, "pnpm-workspace.yaml"), workspace);
  if (lockfile) writeFileSync(join(dir, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
  const manifest = installed ?? {
    name: "diff",
    version: "8.0.2",
    exports: { ".": { types: "./index.d.ts", import: "./index.mjs" } },
  };
  const installedDir = join(dir, "node_modules", "diff");
  mkdirSync(installedDir, { recursive: true });
  writeJson(join(installedDir, "package.json"), manifest);
  return dir;
}

function packument({ license = "BSD-3-Clause", publishedDaysAgo = 40, latestDaysAgo = publishedDaysAgo } = {}) {
  const now = Date.now();
  return {
    name: "diff",
    versions: { "8.0.2": { license } },
    time: {
      created: new Date(now - 4000 * DAY_MS).toISOString(),
      modified: new Date(now - DAY_MS).toISOString(),
      "8.0.2": new Date(now - publishedDaysAgo * DAY_MS).toISOString(),
      "9.0.0": new Date(now - latestDaysAgo * DAY_MS).toISOString(),
    },
  };
}

function run(mode, dir, registry = packument()) {
  const env = { ...process.env, MOCK_PACKUMENT: JSON.stringify(registry) };
  delete env.GITHUB_STEP_SUMMARY;
  const result = spawnSync(process.execPath, ["--import", mockUrl, SCRIPT, mode, dir], {
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 30000,
  });
  return { status: result.status, out: `${result.stdout}${result.stderr}` };
}

function row(out, id) {
  return out.split("\n").find((line) => line.startsWith(`| ${id} |`)) ?? "";
}

before(() => {
  root = mkdtempSync(join(tmpdir(), "oss-eval-test-"));
  const mockPath = join(root, "mock-fetch.mjs");
  writeFileSync(mockPath, MOCK_FETCH);
  mockUrl = pathToFileURL(mockPath).href;
});

after(() => {
  rmSync(root, { recursive: true, force: true });
});

test("precheck: 条件を満たす試作は通る", () => {
  const { status, out } = run("precheck", makeCandidate("ok-pre"));
  assert.equal(status, 0, out);
});

test("precheck: cooldown が 4320 未満なら失敗する", () => {
  const { status, out } = run("precheck", makeCandidate("short-age", { workspace: "minimumReleaseAge: 1440\n" }));
  assert.equal(status, 1, out);
  assert.match(row(out, "cooldown"), /不通過/);
});

test("precheck: ロックファイルがなければ失敗する", () => {
  const { status, out } = run("precheck", makeCandidate("no-lock", { lockfile: false }));
  assert.equal(status, 1, out);
  assert.match(row(out, "lockfile"), /不通過/);
});

test("precheck: 候補のバージョンが範囲指定ならエラーになる", () => {
  const { status, out } = run("precheck", makeCandidate("range", { pkg: { dependencies: { diff: "^8.0.2" } } }));
  assert.equal(status, 1, out);
  assert.match(out, /完全なバージョン/);
});

test("gate: 条件を満たす候補は G-1〜G-5 を通る", () => {
  const { status, out } = run("gate", makeCandidate("ok-gate"));
  assert.equal(status, 0, out);
  for (const id of ["G-1", "G-2", "G-3", "G-4", "G-5"]) assert.match(row(out, id), /通過/, id);
});

test("gate: 対象外のライセンスは G-1 で落ちる", () => {
  const { status, out } = run("gate", makeCandidate("gpl"), packument({ license: "GPL-3.0" }));
  assert.equal(status, 1, out);
  assert.match(row(out, "G-1"), /不通過/);
});

test("gate: OR で許可ライセンスを含めば G-1 を通り、AND は落ちる", () => {
  assert.equal(run("gate", makeCandidate("or"), packument({ license: "(MIT OR GPL-3.0)" })).status, 0);
  const and = run("gate", makeCandidate("and"), packument({ license: "MIT AND GPL-3.0" }));
  assert.equal(and.status, 1, and.out);
  assert.match(row(and.out, "G-1"), /不通過/);
});

test("gate: 12か月以上リリースがなければ G-2 で落ちる", () => {
  const { status, out } = run("gate", makeCandidate("stale"), packument({ publishedDaysAgo: 500, latestDaysAgo: 400 }));
  assert.equal(status, 1, out);
  assert.match(row(out, "G-2"), /不通過/);
});

test("gate: 公開から3日たっていなければ G-3 で落ちる", () => {
  const { status, out } = run("gate", makeCandidate("fresh"), packument({ publishedDaysAgo: 1 }));
  assert.equal(status, 1, out);
  assert.match(row(out, "G-3"), /不通過/);
});

test("gate: 型定義がなく @types もなければ G-4 で落ちる", () => {
  const dir = makeCandidate("no-types", { installed: { name: "diff", version: "8.0.2", type: "module", main: "index.js" } });
  const { status, out } = run("gate", dir);
  assert.equal(status, 1, out);
  assert.match(row(out, "G-4"), /不通過/);
});

test("gate: @types を devDependencies に書けば G-4 を通る", () => {
  const dir = makeCandidate("at-types", {
    pkg: { devDependencies: { "@types/diff": "8.0.0" } },
    installed: { name: "diff", version: "8.0.2", type: "module", main: "index.js" },
  });
  const { status, out } = run("gate", dir);
  assert.equal(status, 0, out);
  assert.match(row(out, "G-4"), /@types\/diff/);
});

test("gate: ESM の入口がなければ G-5 で落ちる", () => {
  const dir = makeCandidate("cjs", { installed: { name: "diff", version: "8.0.2", main: "index.js", types: "index.d.ts" } });
  const { status, out } = run("gate", dir);
  assert.equal(status, 1, out);
  assert.match(row(out, "G-5"), /不通過/);
});

test("使い方の誤りは終了コード 2", () => {
  assert.equal(run("unknown", makeCandidate("usage")).status, 2);
});
