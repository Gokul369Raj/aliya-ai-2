const fs = require("fs/promises");
const path = require("path");
const dns = require("dns/promises");
const net = require("net");
const http = require("http");
const https = require("https");
const { execFile } = require("child_process");
const { promisify } = require("util");
const execFileAsync = promisify(execFile);
const {
  IGNORED_DIRECTORY_NAMES,
  TEXT_FILE_EXTENSIONS,
} = require("./constants");

function normalizeRepo(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Use a GitHub URL such as https://github.com/owner/repo.");
  }
  if (
    url.protocol !== "https:" ||
    url.hostname !== "github.com" ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/?$/.test(url.pathname)
  )
    throw new Error("Only HTTPS GitHub repository URLs are supported.");
  const parts = url.pathname
    .replace(/\/$/, "")
    .replace(/\.git$/, "")
    .split("/")
    .slice(1);
  if (parts.some((p) => !p || p === "." || p === ".." || p.startsWith("-")))
    throw new Error("Invalid repository name.");
  return `https://github.com/${parts.join("/")}.git`;
}
function normalizeSite(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Enter a complete public website URL, including https://.");
  }
  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    (url.port && !["80", "443"].includes(url.port))
  )
    throw new Error(
      "Use an HTTP(S) website on port 80 or 443 without embedded credentials.",
    );
  // Queries often contain tokens; scans need only an explicit public path.
  if (url.search || url.hash)
    throw new Error(
      "Remove query parameters and fragments from the website URL.",
    );
  const host = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    (net.isIP(host) && !isPublicAddress(host))
  )
    throw new Error("Website checks require a public internet address.");
  return url.href;
}
function isPublicAddress(address) {
  const version = net.isIP(address);
  if (version === 4) {
    const [a, b] = address.split(".").map(Number);
    return !(
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && [0, 168].includes(b)) ||
      (a === 198 && [18, 19, 51].includes(b)) ||
      address.startsWith("203.0.113.")
    );
  }
  // Permit global-unicast IPv6 only; exclude transition, mapping and documentation ranges.
  if (version === 6) {
    const canonical = new URL(`http://[${address}]`).hostname.slice(1, -1);
    if (!/^[23][0-9a-f]{3}:/i.test(canonical)) return false;
    const reserved = new net.BlockList();
    reserved.addSubnet("2001::", 23, "ipv6");
    reserved.addSubnet("2001:db8::", 32, "ipv6");
    reserved.addSubnet("2002::", 16, "ipv6");
    reserved.addSubnet("3fff::", 20, "ipv6");
    return !reserved.check(canonical, "ipv6");
  }
  return false;
}
async function getPublicAddress(hostname) {
  const host = hostname.replace(/^\[|\]$/g, "");
  let dnsTimer;
  const addresses = net.isIP(host)
    ? [{ address: host, family: net.isIP(host) }]
    : await Promise.race([
        dns.lookup(host, { all: true }),
        new Promise((_, reject) => {
          dnsTimer = setTimeout(
            () => reject(new Error("Website DNS lookup timed out.")),
            8000,
          );
        }),
      ]).finally(() => clearTimeout(dnsTimer));
  if (!addresses.length || addresses.some((a) => !isPublicAddress(a.address)))
    throw new Error(
      "The website resolves to a private, reserved or local address.",
    );
  return addresses[0];
}
async function readWebsite(value, signal, redirects = 0) {
  signal?.throwIfAborted();
  const url = new URL(normalizeSite(value));
  const address = await getPublicAddress(url.hostname);
  signal?.throwIfAborted();
  const result = await new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    // Pin the validated IP for the socket. A second DNS resolution must not bypass the policy.
    const req = client.get(
      url,
      {
        signal,
        agent: false,
        lookup: (_hostname, options, callback) =>
          options?.all
            ? callback(null, [address])
            : callback(null, address.address, address.family),
        headers: {
          "User-Agent": "Aliya-Security-Office/1.0 (passive-review)",
          Accept: "text/html,application/json;q=0.8",
          "Accept-Encoding": "identity",
        },
      },
      (res) => {
        const timer = setTimeout(
          () => req.destroy(new Error("Website response timed out.")),
          12000,
        );
        const finish = (data) => {
          clearTimeout(timer);
          resolve(data);
        };
        res.on("error", (err) => {
          clearTimeout(timer);
          reject(err);
        });
        if (
          [301, 302, 303, 307, 308].includes(res.statusCode) &&
          res.headers.location
        ) {
          res.resume();
          finish({ redirect: new URL(res.headers.location, url).href });
          return;
        }
        const chunks = [];
        let bytes = 0;
        let truncated = false;
        res.on("data", (chunk) => {
          const remaining = 1024 * 1024 - bytes;
          if (remaining > 0) chunks.push(chunk.subarray(0, remaining));
          bytes += Math.min(chunk.length, remaining);
          if (chunk.length >= remaining) {
            truncated = true;
            res.destroy();
            finish({
              status: res.statusCode,
              headers: res.headers,
              body: Buffer.concat(chunks).toString("utf8"),
              bytes,
              truncated,
            });
          }
        });
        res.on("end", () =>
          finish({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks).toString("utf8"),
            bytes,
            truncated,
          }),
        );
      },
    );
    req.setTimeout(12000, () =>
      req.destroy(new Error("Website connection timed out.")),
    );
    req.on("error", reject);
  });
  if (result.redirect) {
    if (redirects >= 3)
      throw new Error("Website exceeded the three-redirect limit.");
    const next = new URL(result.redirect);
    if (
      next.hostname !== url.hostname &&
      next.hostname !== `www.${url.hostname}` &&
      `www.${next.hostname}` !== url.hostname
    )
      throw new Error(
        "Redirect leaves the supplied host. Enter the final website URL to review it.",
      );
    return readWebsite(result.redirect, signal, redirects + 1);
  }
  return { ...result, url: url.href };
}
async function readWebsiteAssets(site, signal) {
  const base = new URL(site.url);
  const assets = [...String(site.body || "").matchAll(/<script[^>]+src=["']([^"']+)["']/gi)]
    .map((match) => {
      try { return new URL(match[1], base).href; } catch { return null; }
    })
    .filter(Boolean)
    .filter((url) => {
      const host = new URL(url).hostname;
      return host === base.hostname || host === `www.${base.hostname}` || `www.${host}` === base.hostname;
    })
    .filter((url, index, all) => all.indexOf(url) === index)
    .slice(0, 12);
  const results = [];
  for (const url of assets) {
    signal?.throwIfAborted();
    try {
      const result = await readWebsite(url, signal);
      results.push({ url: result.url, status: result.status, bytes: result.bytes, body: result.body });
    } catch {
      // An unavailable asset is a coverage gap, not a mission failure.
    }
  }
  return results;
}
async function collectFiles(root, signal) {
  const files = [];
  let bytes = 0;
  let skipped = 0;
  let seen = 0;
  let limited = false;
  async function walk(dir) {
    signal?.throwIfAborted();
    for (const item of await fs.readdir(dir, { withFileTypes: true })) {
      signal?.throwIfAborted();
      if (files.length >= 1500 || bytes >= 12 * 1024 * 1024 || seen >= 15000) {
        limited = true;
        return;
      }
      seen++;
      if (item.isSymbolicLink()) {
        skipped++;
        continue;
      }
      const absolute = path.join(dir, item.name);
      if (item.isDirectory()) {
        if (
          !IGNORED_DIRECTORY_NAMES.has(item.name) &&
          !["vendor", "venv", ".venv"].includes(item.name)
        )
          await walk(absolute);
        continue;
      }
      if (!item.isFile()) continue;
      if (
        !TEXT_FILE_EXTENSIONS.has(path.extname(item.name).toLowerCase()) &&
        !/^(?:Dockerfile|\.env(?:\..*)?|.*\.lock|.*\.[cm]js)$/i.test(item.name)
      ) {
        skipped++;
        continue;
      }
      const stat = await fs.stat(absolute);
      if (stat.size > 300000 || bytes + stat.size > 12 * 1024 * 1024) {
        skipped++;
        continue;
      }
      const content = await fs.readFile(absolute, "utf8");
      if (content.includes("\0")) {
        skipped++;
        continue;
      }
      bytes += stat.size;
      files.push({
        path: path.relative(root, absolute).split(path.sep).join("/"),
        content,
      });
    }
  }
  await walk(root);
  return { files, bytes, skipped, limited };
}
async function cloneForReview(repoUrl, destination, signal) {
  await execFileAsync(
    "git",
    [
      "-c",
      "core.hooksPath=/dev/null",
      "-c",
      "protocol.file.allow=never",
      "-c",
      "protocol.ext.allow=never",
      "clone",
      "--depth",
      "1",
      "--single-branch",
      "--no-tags",
      "--",
      normalizeRepo(repoUrl),
      destination,
    ],
    {
      signal,
      timeout: 120000,
      maxBuffer: 1024 * 1024,
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: "0",
        GIT_LFS_SKIP_SMUDGE: "1",
      },
    },
  );
  const { stdout } = await execFileAsync(
    "git",
    ["-C", destination, "rev-parse", "HEAD"],
    { signal, timeout: 5000 },
  );
  return stdout.trim();
}
module.exports = {
  normalizeRepo,
  normalizeSite,
  isPublicAddress,
  getPublicAddress,
  readWebsite,
  readWebsiteAssets,
  collectFiles,
  cloneForReview,
};
