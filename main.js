const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d", { alpha: true });

const districtSelect = document.getElementById("district");
const districtDesc = document.getElementById("district-desc");
const reduceMotionToggle = document.getElementById("reduce-motion");

const DISTRICTS = {
  yuseong: {
    name: "Yuseong-gu (유성구)",
    description: "Thermal-water currents glide in smooth spirals, steady and coherent.",
    speed: 1.0,
    density: 0.95,
    coherence: 0.11,
    curl: 1.45,
    windX: 0.03,
    windY: 0.01,
    windVariation: 0.2,
    jitter: 0.01,
    pulse: false,
    fade: 0.17,
    lineDistance: 118,
    collisionDist: 36,
    lineAlpha: 0.26,
    particleSize: 1.95,
    pointerForce: 0.065,
    palette: {
      a: "#0b1f34",
      b: "#07131f",
      c: "#20577d",
      accent: "#8cd7ff",
      aurora: "#7cffb3",
      particles: ["#9ae7ff", "#66c6ff", "#e5f8ff"]
    }
  },
  seo: {
    name: "Seo-gu (서구)",
    description: "Fast crosswinds sweep the grid, pushing sharp diagonal drift.",
    speed: 1.45,
    density: 0.8,
    coherence: 0.06,
    curl: 0.7,
    windX: 0.18,
    windY: -0.04,
    windVariation: 0.55,
    jitter: 0.038,
    pulse: false,
    fade: 0.16,
    lineDistance: 102,
    collisionDist: 30,
    lineAlpha: 0.22,
    particleSize: 1.72,
    pointerForce: 0.08,
    palette: {
      a: "#24160a",
      b: "#130f0b",
      c: "#6b3a19",
      accent: "#ffbb72",
      aurora: "#70ff9f",
      particles: ["#ffd6a1", "#ff9e5f", "#ffe7ca"]
    }
  },
  jung: {
    name: "Jung-gu (중구)",
    description: "A compact urban pulse flickers through dense particles and short-range links.",
    speed: 0.78,
    density: 1.35,
    coherence: 0.08,
    curl: 1.0,
    windX: 0.01,
    windY: 0,
    windVariation: 0.25,
    jitter: 0.07,
    pulse: true,
    pulseRate: 0.009,
    pulseAmount: 0.12,
    fade: 0.22,
    lineDistance: 88,
    collisionDist: 26,
    lineAlpha: 0.23,
    particleSize: 1.65,
    pointerForce: 0.052,
    palette: {
      a: "#201527",
      b: "#100d14",
      c: "#5a2f69",
      accent: "#ffc8f2",
      aurora: "#8dffb8",
      particles: ["#ffd6f8", "#f8a9de", "#ffe9fb"]
    }
  }
};

const pointer = {
  x: 0,
  y: 0,
  active: false,
  radius: 130
};

let particles = [];
let district = DISTRICTS[districtSelect.value];
let width = 0;
let height = 0;
let dpr = 1;
let reduceMotion = false;
let lastTime = 0;
let userSetReduceMotion = false;
let prevCollisionPairs = new Set();

function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const full = clean.length === 3
    ? clean.split("").map((ch) => ch + ch).join("")
    : clean;
  const int = parseInt(full, 16);
  return {
    r: (int >> 16) & 255,
    g: (int >> 8) & 255,
    b: int & 255
  };
}

function blendRgb(a, b, t) {
  const mix = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * mix,
    g: a.g + (b.g - a.g) * mix,
    b: a.b + (b.b - a.b) * mix
  };
}

function rgbToString(rgb, alpha = 1) {
  return `rgba(${rgb.r.toFixed(0)}, ${rgb.g.toFixed(0)}, ${rgb.b.toFixed(0)}, ${alpha})`;
}

function random(min, max) {
  return min + Math.random() * (max - min);
}

function setThemeVars() {
  const root = document.documentElement;
  root.style.setProperty("--bg-a", district.palette.a);
  root.style.setProperty("--bg-b", district.palette.b);
  root.style.setProperty("--bg-c", district.palette.c);
  root.style.setProperty("--accent", district.palette.accent);
}

function baseParticleCountFromWidth() {
  if (width < 480) return 52;
  if (width < 768) return 74;
  if (width < 1180) return 108;
  return 146;
}

function getParticleCount() {
  const widthBased = baseParticleCountFromWidth();
  const dprPenalty = dpr > 1.4 ? 0.9 : 1;
  const rmPenalty = reduceMotion ? 0.72 : 1;
  const count = Math.floor(widthBased * district.density * dprPenalty * rmPenalty);
  return Math.max(36, Math.min(220, count));
}

function createParticles() {
  const count = getParticleCount();
  const lineBase = hexToRgb(district.palette.accent);
  const highlight = hexToRgb(district.palette.aurora || "#7cffb3");
  particles = Array.from({ length: count }, () => {
    const angle = random(0, Math.PI * 2);
    const v = random(0.08, 0.28) * district.speed;
    const baseColorHex = district.palette.particles[(Math.random() * district.palette.particles.length) | 0];
    return {
      x: random(0, width),
      y: random(0, height),
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v,
      size: random(0.8, 1.2) * district.particleSize,
      heat: 0,
      baseColor: hexToRgb(baseColorHex),
      lineBaseColor: lineBase,
      highlightColor: highlight
    };
  });
  prevCollisionPairs = new Set();
}

function resizeCanvas() {
  width = window.innerWidth;
  height = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 1.8);
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  pointer.radius = Math.max(90, Math.min(width, height) * 0.17);
  createParticles();
}

// Scalar field derivatives create a curl-like vector flow for smooth swirls.
function scalarDerivatives(x, y, time) {
  const nx = x * 0.0055;
  const ny = y * 0.0055;
  const t = time * 0.00022;

  const a = nx + t;
  const b = ny - t * 1.4;
  const c = nx * 1.65 + ny * 1.2 - t * 0.9;
  const d = nx * 2.1 - ny * 1.55 + t * 0.82;

  const dPhiDx =
    Math.cos(a) * 0.0055 +
    0.68 * Math.cos(c) * (1.65 * 0.0055) +
    -0.43 * Math.sin(d) * (2.1 * 0.0055);

  const dPhiDy =
    -Math.sin(b) * 0.0055 +
    0.68 * Math.cos(c) * (1.2 * 0.0055) +
    -0.43 * Math.sin(d) * (-1.55 * 0.0055);

  return { dPhiDx, dPhiDy };
}

function flowVector(x, y, time) {
  const { dPhiDx, dPhiDy } = scalarDerivatives(x, y, time);

  // Perpendicular gradient approximates divergence-minimized swirl flow.
  let fx = dPhiDy * district.curl;
  let fy = -dPhiDx * district.curl;

  const wx = district.windX + Math.sin(y * 0.008 + time * 0.0012) * district.windVariation * 0.03;
  const wy = district.windY + Math.cos(x * 0.007 - time * 0.0014) * district.windVariation * 0.03;

  fx += wx;
  fy += wy;

  return { fx, fy };
}

function handlePointerInfluence(p, dtScale) {
  if (!pointer.active) return { ax: 0, ay: 0 };

  const dx = pointer.x - p.x;
  const dy = pointer.y - p.y;
  const distSq = dx * dx + dy * dy;
  const radiusSq = pointer.radius * pointer.radius;

  if (distSq >= radiusSq || distSq <= 0.8) {
    return { ax: 0, ay: 0 };
  }

  const dist = Math.sqrt(distSq);
  const nX = dx / dist;
  const nY = dy / dist;
  const falloff = 1 - dist / pointer.radius;

  const radial = district.pointerForce * falloff * dtScale;
  const tangential = district.pointerForce * 0.55 * falloff * dtScale;

  return {
    ax: nX * radial + -nY * tangential,
    ay: nY * radial + nX * tangential
  };
}

function updateParticle(p, i, time, dt) {
  const dtScale = Math.min(dt / 16.666, 1.6);
  const flow = flowVector(p.x + i * 0.7, p.y - i * 0.6, time);

  // Coherence controls how strongly particles align with field direction.
  const align = district.coherence * (reduceMotion ? 0.75 : 1) * dtScale;
  const targetVx = flow.fx * district.speed;
  const targetVy = flow.fy * district.speed;

  p.vx += (targetVx - p.vx) * align;
  p.vy += (targetVy - p.vy) * align;

  const jitterScale = district.jitter * (reduceMotion ? 0.35 : 1) * dtScale;
  p.vx += (Math.random() - 0.5) * jitterScale;
  p.vy += (Math.random() - 0.5) * jitterScale;

  const pointerAcc = handlePointerInfluence(p, dtScale);
  p.vx += pointerAcc.ax;
  p.vy += pointerAcc.ay;

  const maxSpeed = district.speed * (reduceMotion ? 0.6 : 1);
  const speedSq = p.vx * p.vx + p.vy * p.vy;
  const maxSq = maxSpeed * maxSpeed;
  if (speedSq > maxSq) {
    const scale = maxSpeed / Math.sqrt(speedSq);
    p.vx *= scale;
    p.vy *= scale;
  }

  p.vx *= 0.992;
  p.vy *= 0.992;
  p.heat *= Math.pow(0.92, dtScale);

  p.x += p.vx;
  p.y += p.vy;

  if (p.x < 0) p.x += width;
  if (p.x > width) p.x -= width;
  if (p.y < 0) p.y += height;
  if (p.y > height) p.y -= height;
}

function drawConnections(time) {
  const baseDistance = district.lineDistance * (reduceMotion ? 0.86 : 1);
  const pulse = district.pulse && !reduceMotion
    ? 1 + Math.sin(time * district.pulseRate) * district.pulseAmount
    : 1;

  const limit = baseDistance * pulse;
  const limitSq = limit * limit;
  const collisionDistSq = district.collisionDist * district.collisionDist;
  const currentCollisionPairs = new Set();

  for (let i = 0; i < particles.length; i += 1) {
    const a = particles[i];
    let links = 0;

    for (let j = i + 1; j < particles.length; j += 1) {
      if (links >= 5) break;

      const b = particles[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const distSq = dx * dx + dy * dy;
      const pairId = i < j ? `${i}|${j}` : `${j}|${i}`;
      const collidingNow = distSq < collisionDistSq;

      // Trigger heat only when entering collision distance (no per-frame spam).
      if (collidingNow) {
        currentCollisionPairs.add(pairId);
        if (!prevCollisionPairs.has(pairId)) {
          a.heat = 1;
          b.heat = 1;
        }

        // Subtle collision response: small repulsion to prevent sticky overlaps.
        if (distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const minDist = district.collisionDist;
          const force = (minDist - dist) * (reduceMotion ? 0.0015 : 0.003);
          const repulsion = Math.max(0, Math.min(0.08, force));
          a.vx += nx * repulsion;
          a.vy += ny * repulsion;
          b.vx -= nx * repulsion;
          b.vy -= ny * repulsion;
        }
      }

      if (distSq < limitSq) {
        const alpha = (1 - distSq / limitSq) * district.lineAlpha;
        const lineHeat = Math.max(a.heat, b.heat);
        const blended = blendRgb(a.lineBaseColor, a.highlightColor, lineHeat);
        const lineAlpha = collidingNow ? Math.min(1, alpha * 1.9 + 0.18) : alpha;
        ctx.strokeStyle = rgbToString(blended, lineAlpha.toFixed(3));
        ctx.lineWidth = collidingNow ? 1.45 : 0.7;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        links += 1;
      }
    }
  }
  prevCollisionPairs = currentCollisionPairs;
}

function drawParticles(time) {
  const pulse = district.pulse && !reduceMotion
    ? 1 + Math.sin(time * district.pulseRate * 1.5) * district.pulseAmount * 0.22
    : 1;

  for (let i = 0; i < particles.length; i += 1) {
    const p = particles[i];
    const color = blendRgb(p.baseColor, p.highlightColor, p.heat);
    if (p.heat > 0.03) {
      const glowAlpha = (p.heat * 0.22).toFixed(3);
      ctx.fillStyle = rgbToString(p.highlightColor, glowAlpha);
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (2.1 + p.heat * 1.8), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = rgbToString(color);
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * pulse, 0, Math.PI * 2);
    ctx.fill();
  }
}

function render(time) {
  const dt = Math.max(0.1, Math.min(34, time - lastTime));
  lastTime = time;

  const pulseFade = district.pulse && !reduceMotion
    ? district.fade + (Math.sin(time * district.pulseRate) * 0.02 + 0.02)
    : district.fade;

  ctx.fillStyle = `rgba(6, 10, 16, ${pulseFade + (reduceMotion ? 0.08 : 0)})`;
  ctx.fillRect(0, 0, width, height);

  for (let i = 0; i < particles.length; i += 1) {
    updateParticle(particles[i], i, time, dt);
  }

  drawConnections(time);
  drawParticles(time);
  requestAnimationFrame(render);
}

function setDistrict(key) {
  district = DISTRICTS[key];
  districtDesc.textContent = district.description;
  setThemeVars();
  createParticles();
}

function onPointerMove(event) {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  pointer.active = true;
}

function onPointerExit() {
  pointer.active = false;
}

function initControls() {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");

  reduceMotion = media.matches;
  reduceMotionToggle.checked = reduceMotion;

  media.addEventListener("change", (event) => {
    if (userSetReduceMotion) return;
    reduceMotion = event.matches;
    reduceMotionToggle.checked = reduceMotion;
    createParticles();
  });

  reduceMotionToggle.addEventListener("change", () => {
    userSetReduceMotion = true;
    reduceMotion = reduceMotionToggle.checked;
    createParticles();
  });

  districtSelect.addEventListener("change", () => {
    setDistrict(districtSelect.value);
  });
}

function initPointer() {
  canvas.addEventListener("pointermove", onPointerMove, { passive: true });
  canvas.addEventListener("pointerdown", onPointerMove, { passive: true });
  canvas.addEventListener("pointerup", onPointerExit, { passive: true });
  canvas.addEventListener("pointercancel", onPointerExit, { passive: true });
  canvas.addEventListener("pointerleave", onPointerExit, { passive: true });
}

window.addEventListener("resize", resizeCanvas);

initControls();
initPointer();
setDistrict(districtSelect.value);
resizeCanvas();
ctx.fillStyle = "rgba(6, 10, 16, 1)";
ctx.fillRect(0, 0, width, height);
requestAnimationFrame((t) => {
  lastTime = t;
  render(t);
});
