import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { GRID_DIM } from "./minesUtils";

export interface MinesCanvasFXHandle {
  burstGem: (tileIndex: number, streak: number) => void;
  explodeMine: (tileIndex: number) => void;
  sparkSecondaryMine: (tileIndex: number) => void;
  victoryFountain: (gemIndices: number[]) => void;
  clear: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape: "diamond" | "circle" | "shard" | "smoke";
  rot: number;
  vRot: number;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  lineWidth: number;
  life: number;
  maxLife: number;
}

interface EnergyOrb {
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface FlashBlob {
  x: number;
  y: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
}

const MinesCanvasFX = forwardRef<MinesCanvasFXHandle>((_, ref) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const wavesRef = useRef<Shockwave[]>([]);
  const orbsRef = useRef<EnergyOrb[]>([]);
  const flashesRef = useRef<FlashBlob[]>([]);
  const rafRef = useRef<number>(0);
  const runningRef = useRef<boolean>(false);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });

  const tileCenter = (tileIndex: number) => {
    const { w, h } = sizeRef.current;
    const col = tileIndex % GRID_DIM;
    const row = Math.floor(tileIndex / GRID_DIM);
    return {
      x: ((col + 0.5) / GRID_DIM) * w,
      y: ((row + 0.5) / GRID_DIM) * h,
    };
  };

  const ensureLoop = () => {
    if (runningRef.current) return;
    runningRef.current = true;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      const { w, h } = sizeRef.current;

      if (!canvas || !ctx || w <= 0 || h <= 0) {
        runningRef.current = false;
        return;
      }

      ctx.clearRect(0, 0, w, h);

      // 1. Radial core flash blobs (additive)
      const flashes = flashesRef.current;
      if (flashes.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = flashes.length - 1; i >= 0; i--) {
          const f = flashes[i];
          f.life += dt;
          if (f.life >= f.maxLife) {
            flashes.splice(i, 1);
            continue;
          }
          const p = f.life / f.maxLife;
          const alpha = Math.pow(1 - p, 2);
          const rad = f.r * (0.65 + p * 0.85);
          const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rad);
          grad.addColorStop(0, `rgba(255, 255, 240, ${(alpha * 0.9).toFixed(3)})`);
          grad.addColorStop(0.4, f.color.replace("ALPHA", (alpha * 0.65).toFixed(3)));
          grad.addColorStop(1, "rgba(0, 0, 0, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(f.x, f.y, rad, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 2. Expanding shockwave rings
      const waves = wavesRef.current;
      for (let i = waves.length - 1; i >= 0; i--) {
        const wv = waves[i];
        wv.life += dt;
        if (wv.life >= wv.maxLife) {
          waves.splice(i, 1);
          continue;
        }
        const p = wv.life / wv.maxLife;
        const eased = 1 - Math.pow(1 - p, 3);
        const curR = wv.r + (wv.maxR - wv.r) * eased;
        const alpha = Math.max(0, 1 - p);
        ctx.save();
        ctx.strokeStyle = wv.color;
        ctx.globalAlpha = alpha * 0.85;
        ctx.lineWidth = Math.max(1, wv.lineWidth * (1 - p * 0.6));
        ctx.beginPath();
        ctx.arc(wv.x, wv.y, curR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Physics particles (emeralds, 24k gold dust, molten embers, volcanic soot)
      const particles = particlesRef.current;
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        const p = pt.life / pt.maxLife;
        pt.vx *= Math.pow(pt.drag, dt * 60);
        pt.vy = pt.vy * Math.pow(pt.drag, dt * 60) + pt.gravity * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.rot += pt.vRot * dt;

        const fade = pt.shape === "smoke" ? (1 - p) * 0.36 : Math.pow(1 - p, 1.45);
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.globalAlpha = Math.max(0, pt.alpha * fade);
        if (pt.shape !== "smoke") {
          ctx.globalCompositeOperation = "lighter";
        }
        ctx.fillStyle = pt.color;

        if (pt.shape === "diamond") {
          const s = pt.size * (1 - p * 0.35);
          ctx.beginPath();
          ctx.moveTo(0, -s * 1.4);
          ctx.lineTo(s * 0.85, 0);
          ctx.lineTo(0, s * 1.4);
          ctx.lineTo(-s * 0.85, 0);
          ctx.closePath();
          ctx.fill();
        } else if (pt.shape === "shard") {
          const s = pt.size * (1 - p * 0.25);
          ctx.fillRect(-s * 0.7, -s * 0.5, s * 1.4, s);
        } else if (pt.shape === "smoke") {
          const s = pt.size * (0.7 + p * 1.6);
          ctx.beginPath();
          ctx.arc(0, 0, s, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const s = pt.size * (1 - p * 0.45);
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(0.6, s), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 4. Curved emerald-gold energy orbs soaring from discovered gem -> Payout HUD
      const orbs = orbsRef.current;
      if (orbs.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        for (let i = orbs.length - 1; i >= 0; i--) {
          const o = orbs[i];
          o.life += dt;
          if (o.life >= o.maxLife) {
            orbs.splice(i, 1);
            continue;
          }
          const t = o.life / o.maxLife;
          const et = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          const inv = 1 - et;
          const x = inv * inv * o.sx + 2 * inv * et * o.cx + et * et * o.tx;
          const y = inv * inv * o.sy + 2 * inv * et * o.cy + et * et * o.ty;

          // Trailing streak
          const tPrev = Math.max(0, et - 0.08);
          const invP = 1 - tPrev;
          const px = invP * invP * o.sx + 2 * invP * tPrev * o.cx + tPrev * tPrev * o.tx;
          const py = invP * invP * o.sy + 2 * invP * tPrev * o.cy + tPrev * tPrev * o.ty;

          const alpha = t < 0.15 ? t / 0.15 : t > 0.82 ? (1 - t) / 0.18 : 1;
          ctx.strokeStyle = o.color;
          ctx.globalAlpha = Math.max(0, alpha * 0.72);
          ctx.lineWidth = o.size * 0.85;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(x, y);
          ctx.stroke();

          ctx.fillStyle = "#ffffff";
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.beginPath();
          ctx.arc(x, y, o.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (
        particles.length > 0 ||
        waves.length > 0 ||
        orbs.length > 0 ||
        flashes.length > 0
      ) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        runningRef.current = false;
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      sizeRef.current = { w: rect.width, h: rect.height };
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };

    resize();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(resize) : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);
    window.addEventListener("resize", resize);

    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(rafRef.current);
      runningRef.current = false;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    burstGem(tileIndex: number, streak: number) {
      const { w } = sizeRef.current;
      if (w <= 0) return;
      const { x, y } = tileCenter(tileIndex);
      const count = Math.min(48, 22 + streak * 4);

      flashesRef.current.push({
        x,
        y,
        r: Math.max(46, w * 0.13),
        color: "rgba(52, 211, 153, ALPHA)",
        life: 0,
        maxLife: 0.34,
      });

      wavesRef.current.push({
        x,
        y,
        r: 12,
        maxR: Math.max(66, w * 0.17),
        color: streak >= 4 ? "#ffe999" : "#34d399",
        lineWidth: 3.2,
        life: 0,
        maxLife: 0.48,
      });

      const palette =
        streak >= 4
          ? ["#34d399", "#6ee7b7", "#ffe999", "#ffd966", "#ffffff"]
          : ["#10b981", "#34d399", "#a7f3d0", "#ffd966"];

      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const speed = 95 + Math.random() * 210 + streak * 10;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 35,
          gravity: 340,
          drag: 0.94,
          size: 2.6 + Math.random() * 4,
          color: palette[i % palette.length],
          alpha: 0.95,
          life: 0,
          maxLife: 0.45 + Math.random() * 0.38,
          shape: i % 3 === 0 ? "diamond" : "circle",
          rot: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 10,
        });
      }

      // Energy orbs streaking up into the Payout counter
      const orbCount = streak >= 4 ? 4 : 2;
      for (let i = 0; i < orbCount; i++) {
        orbsRef.current.push({
          sx: x + (Math.random() - 0.5) * 18,
          sy: y + (Math.random() - 0.5) * 18,
          cx: x + (Math.random() - 0.5) * 140,
          cy: y * 0.45 - 40,
          tx: w * (0.72 + (Math.random() - 0.5) * 0.12),
          ty: -12,
          life: -i * 0.055,
          maxLife: 0.56 + Math.random() * 0.14,
          color: i % 2 === 0 ? "#34d399" : "#ffd966",
          size: 3.4,
        });
      }

      ensureLoop();
    },

    explodeMine(tileIndex: number) {
      const { w } = sizeRef.current;
      if (w <= 0) return;
      const { x, y } = tileCenter(tileIndex);

      // Blazing molten flash + double fire shockwaves
      flashesRef.current.push({
        x,
        y,
        r: Math.max(85, w * 0.28),
        color: "rgba(255, 110, 30, ALPHA)",
        life: 0,
        maxLife: 0.48,
      });

      wavesRef.current.push(
        {
          x,
          y,
          r: 14,
          maxR: Math.max(120, w * 0.38),
          color: "#fb923c",
          lineWidth: 5,
          life: 0,
          maxLife: 0.55,
        },
        {
          x,
          y,
          r: 8,
          maxR: Math.max(90, w * 0.26),
          color: "#fef08a",
          lineWidth: 3,
          life: 0,
          maxLife: 0.36,
        }
      );

      // Volcanic smoke clouds
      for (let i = 0; i < 14; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 35 + Math.random() * 95;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 30,
          gravity: -40,
          drag: 0.92,
          size: 10 + Math.random() * 14,
          color: i % 2 === 0 ? "#3b1710" : "#1c1210",
          alpha: 0.85,
          life: 0,
          maxLife: 0.6 + Math.random() * 0.45,
          shape: "smoke",
          rot: 0,
          vRot: 0,
        });
      }

      // 56 molten embers & flying charred rock fragments
      const fireColors = ["#fffbeb", "#fde047", "#fb923c", "#ef4444", "#dc2626"];
      for (let i = 0; i < 56; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 90 + Math.random() * 340;
        const isRock = i % 5 === 0;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 65,
          gravity: isRock ? 620 : 380,
          drag: isRock ? 0.97 : 0.93,
          size: isRock ? 3.5 + Math.random() * 4 : 2 + Math.random() * 4.2,
          color: isRock ? "#6b2b1a" : fireColors[i % fireColors.length],
          alpha: 1,
          life: 0,
          maxLife: 0.42 + Math.random() * 0.5,
          shape: isRock ? "shard" : "circle",
          rot: Math.random() * Math.PI,
          vRot: (Math.random() - 0.5) * 14,
        });
      }

      ensureLoop();
    },

    sparkSecondaryMine(tileIndex: number) {
      const { w } = sizeRef.current;
      if (w <= 0) return;
      const { x, y } = tileCenter(tileIndex);
      for (let i = 0; i < 10; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 45 + Math.random() * 115;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 20,
          gravity: 280,
          drag: 0.93,
          size: 2 + Math.random() * 2.5,
          color: i % 2 === 0 ? "#fb923c" : "#ef4444",
          alpha: 0.85,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.25,
          shape: "circle",
          rot: 0,
          vRot: 0,
        });
      }
      ensureLoop();
    },

    victoryFountain(gemIndices: number[]) {
      const { w } = sizeRef.current;
      if (w <= 0) return;
      const targets = gemIndices.length > 0 ? gemIndices : [12];
      const colors = ["#34d399", "#6ee7b7", "#ffe999", "#ffd966", "#ffffff"];

      for (const idx of targets) {
        const { x, y } = tileCenter(idx);
        wavesRef.current.push({
          x,
          y,
          r: 10,
          maxR: Math.max(58, w * 0.14),
          color: "#ffe999",
          lineWidth: 2.5,
          life: 0,
          maxLife: 0.52,
        });
        const perTile = Math.max(8, Math.min(20, Math.floor(85 / targets.length)));
        for (let i = 0; i < perTile; i++) {
          const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
          const speed = 110 + Math.random() * 220;
          particlesRef.current.push({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 40,
            gravity: 360,
            drag: 0.95,
            size: 2.5 + Math.random() * 3.8,
            color: colors[i % colors.length],
            alpha: 0.95,
            life: 0,
            maxLife: 0.55 + Math.random() * 0.45,
            shape: i % 2 === 0 ? "diamond" : "circle",
            rot: Math.random() * Math.PI,
            vRot: (Math.random() - 0.5) * 9,
          });
        }
      }
      ensureLoop();
    },

    clear() {
      particlesRef.current = [];
      wavesRef.current = [];
      orbsRef.current = [];
      flashesRef.current = [];
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (ctx) ctx.clearRect(0, 0, sizeRef.current.w, sizeRef.current.h);
    },
  }));

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none z-30"
    />
  );
});

MinesCanvasFX.displayName = "MinesCanvasFX";

export default MinesCanvasFX;
