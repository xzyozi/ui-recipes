#!/usr/bin/env node
// OSS評価の試作（evaluations/<スロット名>/<候補名>/）を検査する。標準ライブラリのみを使う。
//
// 使い方:
//   node .github/scripts/ossEvalCheck.mjs precheck <試作のディレクトリ>  pnpm install の前に、試作の形式と cooldown の設定を確かめる
//   node .github/scripts/ossEvalCheck.mjs gate <試作のディレクトリ>      pnpm install の後に、足切りの条件 G-1〜G-5 を確かめる
//   node .github/scripts/ossEvalCheck.mjs measure <試作のディレクトリ>   pnpm run build の後に、S-2 と S-4 の値を計測する
//
// 結果は標準出力と GITHUB_STEP_SUMMARY（ある場合）に Markdown で書く。
// 条件を満たさない場合は終了コード 1、使い方の誤りは 2 を返す。
// 選定基準の正本は docs/features/ui-recipes-requirements.md の 5.3。

import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const ALLOWED_LICENSES = new Set(["MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC"]);
const MIN_RELEASE_AGE_MINUTES = 4320; // G-3: 公開から3日
const MAX_LAST_RELEASE_DAYS = 365; // G-2: 直近12か月
const DAY_MS = 24 * 60 * 60 * 1000;
const EXACT_VERSION_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const BUNDLE_EXTENSIONS = [".js", ".mjs", ".cjs", ".css"];

function report(lines) {
  const text = `${lines.join("\n")}\n\n`;
  process.stdout.write(text);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, text);
  }
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function mark(ok) {
  return ok ? "通過" : "**不通過**";
}

function cell(text) {
  return String(text).replaceAll("|", "\\|").replaceAll("\n", " ");
}

// 試作の package.json から、候補のパッケージ名とバージョンを読む。
function loadTarget(dir) {
  const pkgPath = join(dir, "package.json");
  const pkg = readJson(pkgPath);
  const name = pkg.ossEval?.candidate;
  if (typeof name !== "string" || name === "") {
    throw new Error(`${pkgPath} に ossEval.candidate（候補のパッケージ名）がありません`);
  }
  const version = pkg.dependencies?.[name];
  if (typeof version !== "string" || !EXACT_VERSION_RE.test(version)) {
    throw new Error(`${pkgPath} の dependencies に、${name} を完全なバージョン（例: 1.2.3）で書いてください: ${version}`);
  }
  return { pkg, name, version };
}

function installedManifest(dir, name) {
  const path = join(dir, "node_modules", ...name.split("/"), "package.json");
  if (!existsSync(path)) {
    throw new Error(`${name} がインストールされていません（${path}）。先に pnpm install を実行してください`);
  }
  return readJson(path);
}

function hasKeyDeep(value, key) {
  if (value === null || typeof value !== "object") return false;
  return Object.entries(value).some(([k, v]) => k === key || hasKeyDeep(v, key));
}

function stringsDeep(value, out = []) {
  if (typeof value === "string") out.push(value);
  else if (value !== null && typeof value === "object") {
    for (const v of Object.values(value)) stringsDeep(v, out);
  }
  return out;
}

function typesPackageName(name) {
  return name.startsWith("@") ? `@types/${name.slice(1).replace("/", "__")}` : `@types/${name}`;
}

async function fetchPackument(name) {
  const url = `https://registry.npmjs.org/${name.replace("/", "%2f")}`;
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`npm レジストリの取得に失敗しました: ${url}（HTTP ${res.status}）`);
  return res.json();
}

function checkLicense(license) {
  const text = typeof license === "string" ? license : license?.type;
  if (!text) return { ok: false, detail: "license がありません" };
  if (/\bAND\b/.test(text)) return { ok: false, detail: `${text}（AND を含むため手動で確認する）` };
  const ids = text
    .replace(/[()]/g, "")
    .split(/\s+OR\s+/)
    .map((id) => id.trim());
  return { ok: ids.some((id) => ALLOWED_LICENSES.has(id)), detail: text };
}

function precheck(dir) {
  const { name, version } = loadTarget(dir);
  const rows = [];

  const workspacePath = join(dir, "pnpm-workspace.yaml");
  const workspace = existsSync(workspacePath) ? readFileSync(workspacePath, "utf8") : "";
  const age = Number(/^minimumReleaseAge:\s*(\d+)\s*$/m.exec(workspace)?.[1] ?? 0);
  rows.push(["cooldown", `pnpm-workspace.yaml の minimumReleaseAge が ${MIN_RELEASE_AGE_MINUTES} 以上`, age >= MIN_RELEASE_AGE_MINUTES, String(age || "なし")]);

  const hasLock = existsSync(join(dir, "pnpm-lock.yaml"));
  rows.push(["lockfile", "pnpm-lock.yaml がある", hasLock, hasLock ? "あり" : "なし"]);

  const pkg = readJson(join(dir, "package.json"));
  const scripts = ["build", "test"].filter((s) => typeof pkg.scripts?.[s] === "string");
  rows.push(["scripts", "package.json に build と test がある", scripts.length === 2, scripts.join(", ") || "なし"]);

  report([
    `### 前提の確認: ${name}@${version}`,
    "",
    "| 項目 | 条件 | 結果 | 値 |",
    "| --- | --- | --- | --- |",
    ...rows.map(([id, cond, ok, value]) => `| ${id} | ${cell(cond)} | ${mark(ok)} | ${cell(value)} |`),
  ]);
  return rows.every(([, , ok]) => ok);
}

async function gate(dir) {
  const { pkg, name, version } = loadTarget(dir);
  const packument = await fetchPackument(name);
  const meta = packument.versions?.[version];
  if (!meta) throw new Error(`${name}@${version} は npm レジストリにありません`);
  const installed = installedManifest(dir, name);
  const now = Date.now();
  const source = `https://www.npmjs.com/package/${name}/v/${version}`;
  const rows = [];

  const license = checkLicense(meta.license);
  rows.push(["G-1", "ライセンスがMIT、Apache-2.0、BSD、ISC", license.ok, license.detail]);

  const releaseTimes = Object.entries(packument.time ?? {})
    .filter(([key]) => key !== "created" && key !== "modified")
    .map(([, value]) => Date.parse(value))
    .filter((value) => !Number.isNaN(value));
  const latest = releaseTimes.length > 0 ? Math.max(...releaseTimes) : Number.NaN;
  const latestDays = Math.floor((now - latest) / DAY_MS);
  rows.push([
    "G-2",
    "直近12か月以内にリリースがある",
    !Number.isNaN(latest) && latestDays <= MAX_LAST_RELEASE_DAYS,
    Number.isNaN(latest) ? "公開日時が取得できない" : `最新のリリース ${new Date(latest).toISOString().slice(0, 10)}（${latestDays}日前）`,
  ]);

  const published = Date.parse(packument.time?.[version] ?? "");
  const ageMinutes = Math.floor((now - published) / 60000);
  rows.push([
    "G-3",
    "採用するバージョンが公開から3日以上たっている",
    !Number.isNaN(published) && ageMinutes >= MIN_RELEASE_AGE_MINUTES,
    Number.isNaN(published) ? "公開日時が取得できない" : `${version} の公開 ${new Date(published).toISOString().slice(0, 10)}（${Math.floor(ageMinutes / 1440)}日前）`,
  ]);

  const typesPkg = typesPackageName(name);
  const declaredTypes = { ...pkg.dependencies, ...pkg.devDependencies }[typesPkg] !== undefined;
  const bundledTypes =
    Boolean(installed.types || installed.typings) ||
    hasKeyDeep(installed.exports, "types") ||
    existsSync(join(dir, "node_modules", ...name.split("/"), "index.d.ts"));
  rows.push([
    "G-4",
    "型定義がある（同梱、または @types）",
    bundledTypes || declaredTypes,
    bundledTypes ? "同梱" : declaredTypes ? typesPkg : "見つからない",
  ]);

  const esm =
    installed.type === "module" ||
    Boolean(installed.module) ||
    hasKeyDeep(installed.exports, "import") ||
    stringsDeep(installed.exports).some((target) => target.endsWith(".mjs"));
  rows.push(["G-5", "ESMで読み込める", esm, esm ? "type / module / exports で確認" : "ESM の入口が見つからない"]);

  report([
    `### 足切りの条件: ${name}@${version}`,
    "",
    `根拠: ${source}（確認日 ${new Date(now).toISOString().slice(0, 10)}）`,
    "",
    "| ID | 条件 | 結果 | 値 |",
    "| --- | --- | --- | --- |",
    ...rows.map(([id, cond, ok, value]) => `| ${id} | ${cell(cond)} | ${mark(ok)} | ${cell(value)} |`),
  ]);
  return rows.every(([, , ok]) => ok);
}

function listFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...listFiles(path));
    else out.push(path);
  }
  return out;
}

function countProdDependencies(dir, name) {
  const output = execFileSync("pnpm", ["list", "--prod", "--depth", "Infinity", "--json"], {
    cwd: dir,
    encoding: "utf8",
  });
  const parsed = JSON.parse(output);
  const project = Array.isArray(parsed) ? parsed[0] : parsed;
  const root = project?.dependencies?.[name];
  if (!root) throw new Error(`pnpm list の結果に ${name} がありません`);
  const names = new Set();
  const visited = new Set();
  const walk = (deps) => {
    for (const [depName, info] of Object.entries(deps ?? {})) {
      const key = `${depName}@${info?.version ?? ""}`;
      if (visited.has(key)) continue;
      visited.add(key);
      if (depName !== name) names.add(depName);
      walk(info?.dependencies);
    }
  };
  walk(root.dependencies);
  return names.size;
}

function measure(dir) {
  const { name, version } = loadTarget(dir);
  const distDir = join(dir, "dist");
  if (!existsSync(distDir)) throw new Error(`${distDir} がありません。先に pnpm run build を実行してください`);
  const files = listFiles(distDir).filter((file) => BUNDLE_EXTENSIONS.some((ext) => file.endsWith(ext)));
  let raw = 0;
  let gzip = 0;
  for (const file of files) {
    const content = readFileSync(file);
    raw += content.length;
    gzip += gzipSync(content, { level: 9 }).length;
  }
  const kb = (bytes) => (bytes / 1024).toFixed(1);
  const deps = countProdDependencies(dir, name);
  const installed = installedManifest(dir, name);
  const peers = installed.peerDependencies ?? {};
  const nodeVersion = process.version;
  const pnpmVersion = execFileSync("pnpm", ["--version"], { cwd: dir, encoding: "utf8" }).trim();

  report([
    `### 計測: ${name}@${version}`,
    "",
    "| 項目 | 値 |",
    "| --- | --- |",
    `| S-2 ビルド後のサイズ（dist/ の ${BUNDLE_EXTENSIONS.join("、")}） | ${kb(raw)} KB |`,
    `| S-2 gzip後のサイズ | ${kb(gzip)} KB |`,
    `| S-2 本番依存のパッケージ数（候補自身を除く） | ${deps} |`,
    `| S-4 peerDependencies の react | ${cell(peers.react ?? "なし")} |`,
    `| S-4 peerDependencies の react-dom | ${cell(peers["react-dom"] ?? "なし")} |`,
    `| 計測した環境 | Node ${nodeVersion}、pnpm ${pnpmVersion} |`,
  ]);
  return true;
}

async function main() {
  const [mode, dir] = process.argv.slice(2);
  const modes = { precheck, gate, measure };
  if (!modes[mode] || !dir) {
    console.error("使い方: node .github/scripts/ossEvalCheck.mjs <precheck|gate|measure> <試作のディレクトリ>");
    return 2;
  }
  if (!existsSync(join(dir, "package.json"))) {
    console.error(`${dir} に package.json がありません`);
    return 2;
  }
  try {
    return (await modes[mode](dir)) ? 0 : 1;
  } catch (error) {
    report([`### エラー: ${dir}`, "", cell(error instanceof Error ? error.message : String(error))]);
    return 1;
  }
}

process.exitCode = await main();
