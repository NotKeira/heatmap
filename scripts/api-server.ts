import { createServer, type IncomingMessage, type ServerResponse } from "node:http";

type SimulatorConfig = {
  gridSize: number;
  hotspots: number;
  spread: number;
  intensity: number;
  decay: number;
  speed: number;
  running: boolean;
};

type Hotspot = {
  x: number;
  y: number;
  dx: number;
  dy: number;
};

const port = Number(process.env.API_PORT ?? "8787");
const clients = new Set<ServerResponse>();
const bounds = {
  gridSize: [10, 120],
  hotspots: [1, 24],
  spread: [0.1, 10],
  intensity: [1, 300],
  decay: [0.8, 1],
  speed: [0.05, 4]
} as const;

let config: SimulatorConfig = {
  gridSize: 48,
  hotspots: 6,
  spread: 2.4,
  intensity: 120,
  decay: 0.965,
  speed: 0.7,
  running: true
};

let heat = new Float32Array(config.gridSize * config.gridSize);
let hotspots: Hotspot[] = [];
let lastTick = Date.now();

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function randomDirection(speed: number): number {
  return (Math.random() * 2 - 1) * speed;
}

function createHotspots(): Hotspot[] {
  return Array.from({ length: config.hotspots }, () => ({
    x: Math.random() * config.gridSize,
    y: Math.random() * config.gridSize,
    dx: randomDirection(config.speed),
    dy: randomDirection(config.speed)
  }));
}

function resetState(): void {
  heat = new Float32Array(config.gridSize * config.gridSize);
  hotspots = createHotspots();
}

function updateHotspots(delta: number): void {
  for (const spot of hotspots) {
    if (Math.random() < 0.03) {
      spot.dx = randomDirection(config.speed);
      spot.dy = randomDirection(config.speed);
    }
    spot.x += spot.dx * delta;
    spot.y += spot.dy * delta;

    if (spot.x < 0 || spot.x > config.gridSize - 1) {
      spot.dx *= -1;
      spot.x = clamp(spot.x, 0, config.gridSize - 1);
    }
    if (spot.y < 0 || spot.y > config.gridSize - 1) {
      spot.dy *= -1;
      spot.y = clamp(spot.y, 0, config.gridSize - 1);
    }
  }
}

function applyHeat(): void {
  const radius = Math.max(1, Math.ceil(config.spread * 2.2));
  const spreadSq = config.spread * config.spread;
  for (const spot of hotspots) {
    const baseX = Math.round(spot.x);
    const baseY = Math.round(spot.y);
    for (let y = baseY - radius; y <= baseY + radius; y += 1) {
      if (y < 0 || y >= config.gridSize) continue;
      for (let x = baseX - radius; x <= baseX + radius; x += 1) {
        if (x < 0 || x >= config.gridSize) continue;
        const dx = x - spot.x;
        const dy = y - spot.y;
        const distanceSq = dx * dx + dy * dy;
        const heatContribution = config.intensity * Math.exp(-distanceSq / (2 * spreadSq));
        heat[y * config.gridSize + x] += heatContribution;
      }
    }
  }
}

function decayHeat(delta: number): void {
  const factor = Math.pow(config.decay, delta * 4);
  for (let i = 0; i < heat.length; i += 1) {
    heat[i] *= factor;
  }
}

function validateConfigValue(key: keyof SimulatorConfig, value: unknown): number | boolean {
  if (key === "running") {
    if (typeof value !== "boolean") {
      throw new Error("running must be a boolean");
    }
    return value;
  }
  if (typeof value !== "number" || Number.isNaN(value)) {
    throw new Error(`${key} must be a valid number`);
  }
  const [min, max] = bounds[key];
  const normalized = key === "gridSize" || key === "hotspots" ? Math.round(value) : value;
  if (normalized < min || normalized > max) {
    throw new Error(`${key} must be between ${min} and ${max}`);
  }
  return normalized;
}

async function parseJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += part.length;
    if (size > 1024 * 32) {
      throw new Error("request body exceeds 32KB limit");
    }
    chunks.push(part);
  }
  if (chunks.length === 0) {
    return {};
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function writeJson(res: ServerResponse, statusCode: number, body: unknown): void {
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(body));
}

function writeSseFrame(client: ServerResponse): void {
  let peak = 0;
  for (const value of heat) {
    if (value > peak) peak = value;
  }
  const payload = JSON.stringify({
    size: config.gridSize,
    values: Array.from(heat),
    peak,
    timestamp: Date.now()
  });
  client.write(`data: ${payload}\n\n`);
}

function broadcastFrame(): void {
  for (const client of clients) {
    writeSseFrame(client);
  }
}

resetState();

setInterval(() => {
  const now = Date.now();
  const delta = Math.min((now - lastTick) / 16.67, 2);
  lastTick = now;
  if (config.running) {
    decayHeat(delta);
    updateHotspots(delta);
    applyHeat();
  }
  broadcastFrame();
}, 50);

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (req.method === "GET" && url.pathname === "/api/health") {
    writeJson(res, 200, { ok: true, service: "heatmap-api" });
    return;
  }

  if (req.method === "GET" && url.pathname === "/api/config") {
    writeJson(res, 200, { config });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/reset") {
    resetState();
    writeJson(res, 200, { config, reset: true });
    return;
  }

  if (req.method === "POST" && url.pathname === "/api/config") {
    try {
      const parsed = await parseJsonBody(req);
      const payload =
        typeof parsed === "object" && parsed !== null
          ? (parsed as { config?: Record<string, unknown>; reset?: unknown })
          : {};
      const patch = payload.config ?? (parsed as Record<string, unknown>);
      const nextConfig: SimulatorConfig = { ...config };
      let reset = payload.reset === true;

      for (const key of Object.keys(nextConfig) as Array<keyof SimulatorConfig>) {
        if (patch[key] !== undefined) {
          nextConfig[key] = validateConfigValue(key, patch[key]) as never;
          if (key === "gridSize" || key === "hotspots") {
            reset = true;
          }
        }
      }
      config = nextConfig;
      if (reset) {
        resetState();
      }
      writeJson(res, 200, { config });
      return;
    } catch (error) {
      const message = error instanceof Error ? error.message : "invalid request payload";
      writeJson(res, 400, { error: message });
      return;
    }
  }

  if (req.method === "GET" && url.pathname === "/api/stream") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-store",
      Connection: "keep-alive"
    });
    clients.add(res);
    writeSseFrame(res);
    req.on("close", () => {
      clients.delete(res);
      res.end();
    });
    return;
  }

  writeJson(res, 404, { error: "route not found" });
});

server.listen(port, () => {
  process.stdout.write(`Heatmap API listening on http://localhost:${port}\n`);
});
