import express from "express";
import fetch from "node-fetch";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import cors from "cors";
import NodeCache from "node-cache";
import dns from "dns/promises";
import net from "net";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// Rate limiter
const limiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // limit each IP to 60 requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// Simple in-memory cache for GET responses (short-lived)
const cache = new NodeCache({ stdTTL: 30, checkperiod: 60 });

// Helpers
function isPrivateIPv4(addr) {
  // addr expected like "127.0.0.1"
  if (!addr || net.isIP(addr) !== 4) return false;
  const parts = addr.split(".").map(Number);
  if (parts[0] === 10) return true;
  if (parts[0] === 127) return true;
  if (parts[0] === 169 && parts[1] === 254) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  return false;
}

function isLocalhostName(hostname) {
  const lower = (hostname || "").toLowerCase();
  if (lower === "localhost" || lower === "127.0.0.1" || lower === "::1") return true;
  return false;
}

async function validateUrlForProxy(urlString) {
  try {
    const url = new URL(urlString);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return { ok: false, reason: "Only HTTP/S protocols are allowed." };
    }
    const hostname = url.hostname;
    if (isLocalhostName(hostname)) {
      return { ok: false, reason: "Localhost/loopback names are blocked." };
    }

    // Resolve DNS to get IP address(es)
    let addresses = [];
    try {
      const res = await dns.lookup(hostname, { all: true });
      addresses = res.map(r => r.address);
    } catch (e) {
      return { ok: false, reason: "DNS lookup failed." };
    }

    for (const addr of addresses) {
      if (net.isIP(addr) === 4 && isPrivateIPv4(addr)) {
        return { ok: false, reason: "Blocking request to private/local IP ranges." };
      }
      // For IPv6, block loopback and unique-local fc00::/7
      if (net.isIP(addr) === 6) {
        if (addr === "::1" || addr.startsWith("fc") || addr.startsWith("FD") || addr.startsWith("fd")) {
          return { ok: false, reason: "Blocking request to local/private IPv6." };
        }
      }
    }

    return { ok: true };
  } catch (err) {
    return { ok: false, reason: "Invalid URL." };
  }
}

// Proxy endpoint (GET)
app.get("/api/proxy", async (req, res) => {
  const target = req.query.url;
  if (!target) return res.status(400).json({ error: "Missing url parameter" });

  const v = await validateUrlForProxy(target);
  if (!v.ok) return res.status(400).json({ error: v.reason });

  // cache key
  const cacheKey = `GET::${target}`;
  const cached = cache.get(cacheKey);
  if (cached) return res.set(cached.headers).status(200).send(cached.body);

  try {
    const r = await fetch(target, {
      method: "GET",
      headers: {
        "User-Agent": "Rivo-Tabs-Proxy/1.0",
      },
      redirect: "follow",
      timeout: 15000
    });

    const contentType = r.headers.get("content-type") || "application/octet-stream";
    const body = await r.arrayBuffer();
    const buf = Buffer.from(body);

    // store in cache for small GETs
    if (buf.length < 200000) {
      cache.set(cacheKey, { headers: { "content-type": contentType }, body: buf });
    }

    res.set("content-type", contentType);
    res.status(r.status).send(buf);
  } catch (err) {
    console.error("Proxy error:", err);
    res.status(502).json({ error: "Upstream fetch failed" });
  }
});

// Proxy endpoint (POST/others) - safer, no caching
app.post("/api/proxy", async (req, res) => {
  const { url, method = "GET", headers = {}, body } = req.body || {};
  if (!url) return res.status(400).json({ error: "Missing url in body" });

  const v = await validateUrlForProxy(url);
  if (!v.ok) return res.status(400).json({ error: v.reason });

  try {
    const r = await fetch(url, {
      method: method.toUpperCase(),
      headers: {
        ...headers,
        "User-Agent": "Rivo-Tabs-Proxy/1.0",
      },
      body: body ? JSON.stringify(body) : undefined,
      redirect: "follow",
      timeout: 20000
    });

    const contentType = r.headers.get("content-type") || "application/octet-stream";
    const respBody = await r.arrayBuffer();
    const buf = Buffer.from(respBody);

    res.set("content-type", contentType);
    res.status(r.status).send(buf);
  } catch (err) {
    console.error("Proxy error:", err);
    res.status(502).json({ error: "Upstream fetch failed" });
  }
});

// Serve frontend
app.use(express.static(path.join(__dirname, "public")));
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`Rivo Tabs proxy server listening on port ${PORT}`);
});
