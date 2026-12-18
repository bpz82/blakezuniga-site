#!/usr/bin/env node
// tools/runpod-gpu-suite.mjs
// Spins up an on-demand Runpod Secure Cloud GPU pod (preferring NVIDIA L4, fallback RTX 4090),
// uploads a clean git archive of HEAD, runs tools/suite.mjs (or --only checks) with real GPU WebGL,
// and ALWAYS terminates and deletes the pod in try/finally + SIGINT/SIGTERM handlers.
//
// Usage:
//   node tools/runpod-gpu-suite.mjs [--tree <dir>] [--only id,id] [--affected] [--changed f1,f2]
//                                   [--target <url> | --no-target] [--gpu "<gpuTypeId>"]
//                                   [--boot-timeout 360] [--browser-jobs 2]
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const GRAPHQL_URL = 'https://api.runpod.io/graphql';
const DEFAULT_IMAGE = process.env.RUNPOD_PLAYWRIGHT_IMAGE || 'mcr.microsoft.com/playwright:v1.59.1-noble';
const DEFAULT_GPUS = ['NVIDIA L4', 'NVIDIA GeForce RTX 4090'];
const SECRET_PATH = process.env.RUNPOD_KEY_FILE || '/home/box/.secrets/runpod_api_key';

// ---------- parse args ----------
const argv = process.argv.slice(2);
const opt = {
  tree: SELF_ROOT,
  only: '',
  affected: false,
  changed: '',
  target: '',
  noTarget: true,
  gpu: '',
  bootTimeoutSec: 360,
  browserJobs: 2,
};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i], v = () => argv[++i];
  if (a === '--tree') opt.tree = path.resolve(v());
  else if (a === '--only') opt.only = v();
  else if (a === '--affected') opt.affected = true;
  else if (a === '--changed') { opt.changed = v(); opt.affected = true; }
  else if (a === '--target') { opt.target = v(); opt.noTarget = false; }
  else if (a === '--no-target') { opt.noTarget = true; opt.target = ''; }
  else if (a === '--gpu') opt.gpu = v();
  else if (a === '--boot-timeout') opt.bootTimeoutSec = Math.max(60, +v() || 360);
  else if (a === '--browser-jobs') opt.browserJobs = Math.max(1, +v() || 2);
  else { console.error('Unknown arg: ' + a); process.exit(2); }
}

function loadApiKey() {
  if (process.env.RUNPOD_API_KEY) return process.env.RUNPOD_API_KEY.trim();
  if (fs.existsSync(SECRET_PATH)) return fs.readFileSync(SECRET_PATH, 'utf8').trim();
  throw new Error('Runpod API key not found in RUNPOD_API_KEY or ' + SECRET_PATH);
}
const API_KEY = loadApiKey();

async function gql(query) {
  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + API_KEY,
    },
    body: JSON.stringify({ query }),
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { throw new Error('Runpod non-JSON response (' + res.status + '): ' + text.slice(0, 300)); }
  if (json.errors?.length) {
    throw new Error('Runpod GraphQL error: ' + json.errors.map((e) => e.message).join('; '));
  }
  return json.data;
}

async function getAccountState() {
  const data = await gql('{ myself { clientBalance currentSpendPerHr pods { id name desiredStatus } } }');
  return data.myself;
}

async function getPodRuntime(podId) {
  const data = await gql(`{ pod(input: { podId: "${podId}" }) { id desiredStatus lastStatusChange runtime { uptimeInSeconds ports { privatePort publicPort type } gpus { id gpuUtilPercent } } } }`);
  return data.pod;
}

let activePodId = null;
let cleaningUp = false;

async function terminatePod(podId) {
  if (!podId) return;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      await gql(`mutation { podTerminate(input: { podId: "${podId}" }) }`);
      return;
    } catch (err) {
      console.error(`[runpod] podTerminate attempt ${attempt} failed: ${err.message}`);
      await new Promise((r) => setTimeout(r, 2000 * attempt));
    }
  }
}

async function cleanupAndExit(signal, code) {
  if (cleaningUp) return;
  cleaningUp = true;
  if (activePodId) {
    console.error(`[runpod] Caught ${signal}; terminating pod ${activePodId}...`);
    await terminatePod(activePodId);
    activePodId = null;
  }
  process.exit(code);
}
process.on('SIGINT', () => cleanupAndExit('SIGINT', 130));
process.on('SIGTERM', () => cleanupAndExit('SIGTERM', 143));

// Self-contained HTTP runner launched inside the Runpod container on port 8888.
const POD_SERVER_JS = `
const http = require("http");
const fs = require("fs");
const path = require("path");
const { execSync, spawnSync } = require("child_process");

const TOKEN = process.env.RUNNER_TOKEN || "";
let gpuInfo = "unknown";
try { gpuInfo = execSync("nvidia-smi --query-gpu=name,driver_version --format=csv,noheader", { encoding: "utf8" }).trim(); } catch (e) { gpuInfo = "nvidia-smi unavailable: " + e.message; }

function findPlaywrightCore() {
  const candidates = [
    "/tmp/pw/node_modules/playwright-core/index.mjs",
    "/usr/lib/node_modules/playwright-core/index.mjs",
    "/usr/local/lib/node_modules/playwright-core/index.mjs",
  ];
  for (const c of candidates) if (fs.existsSync(c)) return c;
  fs.mkdirSync("/tmp/pw", { recursive: true });
  execSync("npm --prefix /tmp/pw install --no-save playwright-core@1.59.1", { stdio: "pipe" });
  return "/tmp/pw/node_modules/playwright-core/index.mjs";
}

async function probeGpuArgs(pwPath) {
  const pw = await import("file://" + pwPath);
  const candidates = [
    { channel: "chromium", args: ["--use-gl=angle", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"] },
    { channel: "chromium", args: ["--use-gl=angle", "--use-angle=egl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"] },
    { channel: "chromium", args: ["--use-gl=egl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"] },
    { channel: "", args: ["--use-gl=angle", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"] },
    { channel: "", args: ["--use-gl=angle", "--use-angle=egl", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"] },
    { channel: "", args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox", "--disable-dev-shm-usage"] },
  ];
  const tried = [];
  let fallback = null;
  for (const c of candidates) {
    let browser;
    try {
      const launchOpts = { args: c.args };
      if (c.channel) launchOpts.channel = c.channel;
      browser = await pw.chromium.launch(launchOpts);
      const page = await browser.newPage();
      const renderer = await page.evaluate(() => {
        const cv = document.createElement("canvas");
        const gl = cv.getContext("webgl2") || cv.getContext("webgl");
        if (!gl) return "NO_WEBGL";
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      });
      await browser.close();
      tried.push({ channel: c.channel || "default", args: c.args.slice(0, 3).join(" "), renderer });
      if (renderer && renderer !== "NO_WEBGL") {
        if (!/swiftshader|llvmpipe|softpipe/i.test(renderer)) {
          return { ...c, renderer, tried };
        }
        if (!fallback) fallback = { ...c, renderer, tried };
      }
    } catch (e) {
      tried.push({ channel: c.channel || "default", args: c.args.slice(0, 3).join(" "), error: String(e.message).slice(0, 140) });
      if (browser) await browser.close().catch(() => {});
    }
  }
  return fallback || { channel: "", args: candidates[candidates.length - 1].args, renderer: "fallback-swiftshader", tried };
}

let jobState = { status: "idle", phase: "idle" };
const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ ok: true, gpu: gpuInfo, node: process.version }));
  }
  if (req.method === "GET" && req.url === "/status") {
    if (req.headers["authorization"] !== "Bearer " + TOKEN) {
      res.writeHead(401); return res.end("unauthorized");
    }
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify(jobState));
  }
  if (req.method === "POST" && req.url.startsWith("/run")) {
    if (req.headers["authorization"] !== "Bearer " + TOKEN) {
      res.writeHead(401); return res.end("unauthorized");
    }
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const u = new URL(req.url, "http://localhost");
      const suiteArgs = JSON.parse(u.searchParams.get("args") || "[]");
      const body = Buffer.concat(chunks);
      fs.writeFileSync("/tmp/repo.tar.gz", body);
      jobState = { status: "running", phase: "extracting", startedAt: Date.now() };
      res.writeHead(202, { "content-type": "application/json" });
      res.end(JSON.stringify({ accepted: true }));

      (async () => {
        const t0 = Date.now();
        try {
          fs.rmSync("/tmp/repo", { recursive: true, force: true });
          fs.mkdirSync("/tmp/repo", { recursive: true });
          execSync("tar -xzf /tmp/repo.tar.gz -C /tmp/repo");
          execSync("git -C /tmp/repo init -q && git -C /tmp/repo config user.email bot@local && git -C /tmp/repo config user.name bot && git -C /tmp/repo add -A && git -C /tmp/repo commit -q -m snapshot");

          jobState = { status: "running", phase: "installing-playwright-core", elapsedMs: Date.now() - t0 };
          const pwPath = findPlaywrightCore();
          const pwDir = path.dirname(path.dirname(pwPath));
          fs.mkdirSync("/workspace/website/node-checks", { recursive: true });
          fs.rmSync("/workspace/website/node-checks/node_modules", { recursive: true, force: true });
          fs.symlinkSync(pwDir, "/workspace/website/node-checks/node_modules");
          if (fs.existsSync("/tmp/repo/vendor/three")) {
            fs.mkdirSync("/workspace/website/check-deps/node_modules", { recursive: true });
            fs.rmSync("/workspace/website/check-deps/node_modules/three", { recursive: true, force: true });
            fs.symlinkSync("/tmp/repo/vendor/three", "/workspace/website/check-deps/node_modules/three");
          }

          jobState = { status: "running", phase: "probing-gpu-webgl", elapsedMs: Date.now() - t0 };
          const probe = await probeGpuArgs(pwPath);
          const env = {
            ...process.env,
            PW: pwPath,
            PLAYWRIGHT_BROWSERS_PATH: process.env.PLAYWRIGHT_BROWSERS_PATH || "/ms-playwright",
            ZG_BROWSER_ARGS: JSON.stringify(probe.args),
            TMPDIR: "/tmp",
          };
          if (probe.channel) env.ZG_BROWSER_CHANNEL = probe.channel;
          else delete env.ZG_BROWSER_CHANNEL;

          jobState = { status: "running", phase: "running-suite", webglRenderer: probe.renderer, elapsedMs: Date.now() - t0 };
          const { spawn } = require("child_process");
          const child = spawn("node", ["tools/suite.mjs", "--tree", "/tmp/repo", ...suiteArgs], { cwd: "/tmp/repo", env });
          let stdout = "", stderr = "";
          child.stdout.on("data", (d) => { stdout += d.toString(); });
          child.stderr.on("data", (d) => { stderr += d.toString(); });
          child.on("close", (code) => {
            jobState = {
              status: "done",
              exitCode: code ?? 1,
              durationMs: Date.now() - t0,
              gpu: gpuInfo,
              webglRenderer: probe.renderer,
              browserChannel: probe.channel || "default",
              browserArgs: probe.args,
              probeTried: probe.tried,
              stdout,
              stderr,
            };
          });
        } catch (err) {
          jobState = { status: "done", exitCode: 1, durationMs: Date.now() - t0, error: String(err.stack || err) };
        }
      })();
    });
    return;
  }
  res.writeHead(404); res.end("not found");
});
server.listen(8888, "0.0.0.0", () => console.log("runpod-gpu-runner ready on 8888 | GPU:", gpuInfo));
`;

async function createPod(gpuCandidates, token) {
  const b64 = Buffer.from(POD_SERVER_JS, 'utf8').toString('base64');
  // Keep dockerArgs short and shell-safe; pass the runner code via env RUNNER_B64.
  const dockerArgs = 'bash -c "which node base64 printenv > /tmp/err.log 2>&1; printenv RUNNER_B64 | base64 -d > /tmp/r.js 2>> /tmp/err.log; node /tmp/r.js >> /tmp/err.log 2>&1; python3 -m http.server 8888 --directory /tmp"';
  const podName = `bz-suite-${Date.now().toString(36)}`;

  let lastErr = null;
  for (const gpuTypeId of gpuCandidates) {
    try {
      console.log(`[runpod] Requesting Secure Cloud GPU pod: ${gpuTypeId}...`);
      const data = await gql(`mutation {
        podFindAndDeployOnDemand(input: {
          cloudType: SECURE
          gpuCount: 1
          volumeInGb: 0
          containerDiskInGb: 20
          minVcpuCount: 2
          minMemoryInGb: 8
          gpuTypeId: ${JSON.stringify(gpuTypeId)}
          name: ${JSON.stringify(podName)}
          imageName: ${JSON.stringify(DEFAULT_IMAGE)}
          dockerArgs: ${JSON.stringify(dockerArgs)}
          ports: "8888/http"
          startSsh: false
          env: [
            { key: "RUNNER_TOKEN", value: ${JSON.stringify(token)} },
            { key: "RUNNER_B64", value: ${JSON.stringify(b64)} }
          ]
        }) {
          id
          name
          costPerHr
          machineId
        }
      }`);
      const pod = data.podFindAndDeployOnDemand;
      if (pod?.id) {
        return { ...pod, gpuTypeId };
      }
    } catch (err) {
      lastErr = err;
      console.log(`[runpod] ${gpuTypeId} unavailable: ${err.message}`);
    }
  }
  throw lastErr || new Error('No requested Secure Cloud GPU available');
}

async function waitForHealth(podId, timeoutSec) {
  const url = `https://${podId}-8888.proxy.runpod.net/health`;
  const deadline = Date.now() + timeoutSec * 1000;
  let lastStatus = 'starting';
  let iter = 0;
  while (Date.now() < deadline) {
    iter++;
    if (iter % 3 === 1) {
      try {
        const info = await getPodRuntime(podId);
        const rt = info?.runtime;
        console.log(`[runpod] Pod status: ${info?.desiredStatus} | uptime=${rt?.uptimeInSeconds ?? 'pulling'}s | ports=${JSON.stringify(rt?.ports || [])} | last=${lastStatus} | change=${info?.lastStatusChange || ''}`);
      } catch (e) {
        console.log(`[runpod] Pod status query err: ${e.message}`);
      }
    }
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (r.ok) {
        const j = await r.json();
        if (j?.ok) return j;
      }
      lastStatus = 'HTTP ' + r.status;
      if (r.status === 404) {
        try {
          const er = await fetch(`https://${podId}-8888.proxy.runpod.net/err.log`, { signal: AbortSignal.timeout(5000) });
          if (er.ok) throw new Error('Container startup failed; /tmp/err.log:\n' + await er.text());
        } catch (e2) { if (String(e2.message).includes('/tmp/err.log')) throw e2; }
      }
    } catch (e) {
      if (String(e.message).includes('/tmp/err.log')) throw e;
      lastStatus = e.name === 'TimeoutError' ? 'timeout' : (e.cause?.code || e.message);
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
  throw new Error(`Pod ${podId} did not pass /health within ${timeoutSec}s (last: ${lastStatus})`);
}

async function main() {
  const tStart = Date.now();
  const preState = await getAccountState();
  const preBalance = preState.clientBalance;
  console.log(`[runpod] Pre-run balance: $${preBalance.toFixed(4)} | active pods: ${preState.pods.length}`);

  const tarRes = spawnSync('sh', ['-c', 'git -C "$0" archive --format=tar.gz HEAD', opt.tree], {
    maxBuffer: 128 * 1024 * 1024,
  });
  if (tarRes.status !== 0) {
    throw new Error('git archive failed: ' + tarRes.stderr.toString('utf8'));
  }
  const tarBuf = tarRes.stdout;
  console.log(`[runpod] Packed clean git archive: ${(tarBuf.length / 1024 / 1024).toFixed(2)} MB`);

  const suiteArgs = ['--browser-jobs', String(opt.browserJobs)];
  if (opt.noTarget) suiteArgs.push('--no-target');
  else if (opt.target) suiteArgs.push('--target', opt.target);
  if (opt.only) suiteArgs.push('--only', opt.only);
  if (opt.affected) suiteArgs.push('--affected');
  if (opt.changed) suiteArgs.push('--changed', opt.changed);

  const token = crypto.randomBytes(24).toString('hex');
  const gpuList = opt.gpu ? [opt.gpu] : DEFAULT_GPUS;

  let exitCode = 1;
  try {
    const pod = await createPod(gpuList, token);
    activePodId = pod.id;
    console.log(`[runpod] Pod created: ${pod.id} (${pod.gpuTypeId}, $${pod.costPerHr}/hr). Waiting up to ${opt.bootTimeoutSec}s for boot...`);

    const health = await waitForHealth(pod.id, opt.bootTimeoutSec);
    const bootSec = ((Date.now() - tStart) / 1000).toFixed(1);
    console.log(`[runpod] Pod ready in ${bootSec}s | GPU: ${health.gpu} | Node: ${health.node}`);

    const runUrl = `https://${pod.id}-8888.proxy.runpod.net/run?args=${encodeURIComponent(JSON.stringify(suiteArgs))}`;
    const runRes = await fetch(runUrl, {
      method: 'POST',
      headers: {
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'application/gzip',
      },
      body: tarBuf,
      signal: AbortSignal.timeout(60000),
    });
    if (!runRes.ok) throw new Error('POST /run failed: HTTP ' + runRes.status + ' ' + (await runRes.text()).slice(0, 200));

    // Poll GET /status every 5s so long suite runs never hit Runpod's 100s HTTP proxy timeout
    const statusUrl = `https://${pod.id}-8888.proxy.runpod.net/status`;
    let payload = null;
    let lastPhase = '';
    const runDeadline = Date.now() + 1200000;
    while (Date.now() < runDeadline) {
      await new Promise((r) => setTimeout(r, 5000));
      const sr = await fetch(statusUrl, {
        headers: { 'Authorization': 'Bearer ' + token },
        signal: AbortSignal.timeout(15000),
      });
      if (!sr.ok) continue;
      const sj = await sr.json();
      if (sj.phase && sj.phase !== lastPhase) {
        lastPhase = sj.phase;
        console.log(`[runpod] Phase: ${sj.phase}${sj.webglRenderer ? ' | WebGL: ' + sj.webglRenderer : ''}`);
      }
      if (sj.status === 'done') {
        payload = sj;
        break;
      }
    }
    if (!payload) throw new Error('Timed out waiting for GPU suite job to complete');
    console.log(`[runpod] WebGL renderer: ${payload.webglRenderer || 'unknown'} (channel: ${payload.browserChannel || 'default'})`);
    if (payload.probeTried) {
      for (const p of payload.probeTried) {
        console.log(`[runpod]   probe: channel=${p.channel} args="${p.args}" -> ${p.renderer || p.error}`);
      }
    }
    console.log(`[runpod] Suite runtime on GPU pod: ${((payload.durationMs || 0) / 1000).toFixed(1)}s | exit: ${payload.exitCode}`);
    if (payload.stdout) process.stdout.write(payload.stdout);
    if (payload.stderr) process.stderr.write(payload.stderr);
    if (payload.error) console.error('[runpod] Remote error:', payload.error);
    exitCode = payload.exitCode ?? 1;
  } finally {
    if (activePodId) {
      const pid = activePodId;
      console.log(`[runpod] Terminating pod ${pid}...`);
      await terminatePod(pid);
      activePodId = null;
    }
    await new Promise((r) => setTimeout(r, 4000));
    const postState = await getAccountState();
    const spent = Math.max(0, preBalance - postState.clientBalance);
    const totalSec = ((Date.now() - tStart) / 1000).toFixed(1);
    console.log(`[runpod] Verified active pods: ${postState.pods.length} | Total wall time: ${totalSec}s | Cost: $${spent.toFixed(4)} | Remaining balance: $${postState.clientBalance.toFixed(4)}`);
    if (postState.pods.length > 0) {
      console.error('[runpod] WARNING: active pods still present:', postState.pods.map((p) => p.id).join(', '));
    }
  }
  process.exit(exitCode);
}

main().catch((err) => {
  console.error('[runpod] ERROR:', err.message);
  process.exit(1);
});
