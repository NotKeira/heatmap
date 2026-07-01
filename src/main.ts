type SimulatorConfig = {
  gridSize: number;
  hotspots: number;
  spread: number;
  intensity: number;
  decay: number;
  speed: number;
  running: boolean;
};

type FramePayload = {
  size: number;
  values: number[];
  peak: number;
  timestamp: number;
};

const api = {
  config: "/api/config",
  stream: "/api/stream",
  reset: "/api/reset"
};

const canvasElement = document.querySelector<HTMLCanvasElement>("#heatmap");
if (!canvasElement) throw new Error("Heatmap canvas not found.");
const canvas = canvasElement;

const context = canvas.getContext("2d");
if (!context) throw new Error("2D context is not available.");
const ctx = context;

const controls = {
  gridSize: document.querySelector<HTMLInputElement>("#gridSize"),
  hotspots: document.querySelector<HTMLInputElement>("#hotspots"),
  spread: document.querySelector<HTMLInputElement>("#spread"),
  intensity: document.querySelector<HTMLInputElement>("#intensity"),
  decay: document.querySelector<HTMLInputElement>("#decay"),
  speed: document.querySelector<HTMLInputElement>("#speed"),
  toggle: document.querySelector<HTMLButtonElement>("#toggle"),
  reset: document.querySelector<HTMLButtonElement>("#reset")
};

for (const [name, element] of Object.entries(controls)) {
  if (!element) throw new Error(`Missing control: ${name}`);
}

let currentConfig: SimulatorConfig = {
  gridSize: Number(controls.gridSize!.value),
  hotspots: Number(controls.hotspots!.value),
  spread: Number(controls.spread!.value),
  intensity: Number(controls.intensity!.value),
  decay: Number(controls.decay!.value),
  speed: Number(controls.speed!.value),
  running: true
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function colorScale(value: number, peak: number): string {
  const normalized = peak === 0 ? 0 : clamp(value / peak, 0, 1);
  const hue = (1 - normalized) * 240;
  const lightness = 12 + normalized * 45;
  return `hsl(${hue} 100% ${lightness}%)`;
}

function syncInputs(config: SimulatorConfig): void {
  controls.gridSize!.value = String(config.gridSize);
  controls.hotspots!.value = String(config.hotspots);
  controls.spread!.value = String(config.spread);
  controls.intensity!.value = String(config.intensity);
  controls.decay!.value = String(config.decay);
  controls.speed!.value = String(config.speed);
  controls.toggle!.textContent = config.running ? "Pause" : "Resume";
}

function readConfigFromInputs(): SimulatorConfig {
  return {
    gridSize: Number(controls.gridSize!.value),
    hotspots: Number(controls.hotspots!.value),
    spread: Number(controls.spread!.value),
    intensity: Number(controls.intensity!.value),
    decay: Number(controls.decay!.value),
    speed: Number(controls.speed!.value),
    running: currentConfig.running
  };
}

async function updateConfig(nextConfig: Partial<SimulatorConfig>, reset = false): Promise<void> {
  const response = await fetch(api.config, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ config: nextConfig, reset })
  });
  if (!response.ok) {
    throw new Error(`Config update failed with status ${response.status}`);
  }
  const data = (await response.json()) as { config: SimulatorConfig };
  currentConfig = data.config;
  syncInputs(currentConfig);
}

async function loadConfig(): Promise<void> {
  const response = await fetch(api.config, { method: "GET" });
  if (!response.ok) {
    throw new Error(`Failed to load config: ${response.status}`);
  }
  const data = (await response.json()) as { config: SimulatorConfig };
  currentConfig = data.config;
  syncInputs(currentConfig);
}

async function resetSimulation(): Promise<void> {
  const response = await fetch(api.reset, { method: "POST" });
  if (!response.ok) {
    throw new Error(`Reset failed with status ${response.status}`);
  }
}

function drawFrame(frame: FramePayload): void {
  const { size, values, peak } = frame;
  const cell = canvas.width / size;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const value = values[y * size + x] ?? 0;
      ctx.fillStyle = colorScale(value, peak);
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
}

function connectStream(): void {
  const source = new EventSource(api.stream);
  source.onmessage = (event) => {
    const frame = JSON.parse(event.data) as FramePayload;
    drawFrame(frame);
  };
}

controls.toggle!.addEventListener("click", () => {
  void updateConfig({ running: !currentConfig.running });
});

controls.reset!.addEventListener("click", () => {
  void resetSimulation();
});

for (const input of [
  controls.gridSize!,
  controls.hotspots!,
  controls.spread!,
  controls.intensity!,
  controls.decay!,
  controls.speed!
]) {
  input.addEventListener("change", () => {
    const next = readConfigFromInputs();
    void updateConfig(next, true);
  });
}

void loadConfig().then(connectStream);
