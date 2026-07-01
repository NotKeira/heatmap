type Hotspot = {
  x: number;
  y: number;
  dx: number;
  dy: number;
};

const canvasElement = document.querySelector<HTMLCanvasElement>("#heatmap");
if (!canvasElement) {
  throw new Error("Heatmap canvas not found.");
}
const canvas = canvasElement;

const context = canvas.getContext("2d");
if (!context) {
  throw new Error("2D context is not available.");
}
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
  if (!element) {
    throw new Error(`Missing control: ${name}`);
  }
}

let running = true;
let size = Number(controls.gridSize!.value);
let data = new Float32Array(size * size);
let hotspots: Hotspot[] = [];
let previous = performance.now();

function randomDirection(speed: number): number {
  return (Math.random() * 2 - 1) * speed;
}

function createHotspots(): Hotspot[] {
  const count = Number(controls.hotspots!.value);
  const speed = Number(controls.speed!.value);
  return Array.from({ length: count }, () => ({
    x: Math.random() * size,
    y: Math.random() * size,
    dx: randomDirection(speed),
    dy: randomDirection(speed)
  }));
}

function reset(): void {
  size = Number(controls.gridSize!.value);
  data = new Float32Array(size * size);
  hotspots = createHotspots();
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function colorScale(value: number, peak: number): string {
  const normalized = peak === 0 ? 0 : clamp(value / peak, 0, 1);
  const hue = (1 - normalized) * 240;
  const lightness = 12 + normalized * 45;
  return `hsl(${hue} 100% ${lightness}%)`;
}

function updateHotspots(delta: number): void {
  const speed = Number(controls.speed!.value);
  for (const spot of hotspots) {
    if (Math.random() < 0.03) {
      spot.dx = randomDirection(speed);
      spot.dy = randomDirection(speed);
    }
    spot.x += spot.dx * delta;
    spot.y += spot.dy * delta;

    if (spot.x < 0 || spot.x > size - 1) {
      spot.dx *= -1;
      spot.x = clamp(spot.x, 0, size - 1);
    }
    if (spot.y < 0 || spot.y > size - 1) {
      spot.dy *= -1;
      spot.y = clamp(spot.y, 0, size - 1);
    }
  }
}

function applyHeat(): void {
  const spread = Number(controls.spread!.value);
  const intensity = Number(controls.intensity!.value);
  const radius = Math.max(1, Math.ceil(spread * 2.2));

  for (const spot of hotspots) {
    const baseX = Math.round(spot.x);
    const baseY = Math.round(spot.y);
    for (let y = baseY - radius; y <= baseY + radius; y += 1) {
      if (y < 0 || y >= size) continue;
      for (let x = baseX - radius; x <= baseX + radius; x += 1) {
        if (x < 0 || x >= size) continue;
        const dx = x - spot.x;
        const dy = y - spot.y;
        const distanceSq = dx * dx + dy * dy;
        const spreadSq = spread * spread;
        const heat = intensity * Math.exp(-distanceSq / (2 * spreadSq));
        data[y * size + x] += heat;
      }
    }
  }
}

function decayHeat(delta: number): void {
  const decay = Number(controls.decay!.value);
  const factor = Math.pow(decay, delta * 4);
  for (let i = 0; i < data.length; i += 1) {
    data[i] *= factor;
  }
}

function draw(): void {
  const cell = canvas.width / size;
  let peak = 0;
  for (const value of data) {
    if (value > peak) peak = value;
  }

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const value = data[y * size + x];
      ctx.fillStyle = colorScale(value, peak);
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
  }
}

function frame(now: number): void {
  const delta = Math.min((now - previous) / 16.67, 2);
  previous = now;

  if (running) {
    decayHeat(delta);
    updateHotspots(delta);
    applyHeat();
  }
  draw();
  requestAnimationFrame(frame);
}

controls.toggle!.addEventListener("click", () => {
  running = !running;
  controls.toggle!.textContent = running ? "Pause" : "Resume";
});

controls.reset!.addEventListener("click", () => {
  reset();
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
    reset();
  });
}

reset();
requestAnimationFrame(frame);
