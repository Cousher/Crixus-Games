import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

export interface SlotCanvasFXHandle {
  /** Jagged electric Jupiter lightning bolt from an orb to the win/multiplier target + impact burst */
  lightningArc: (fromX: number, fromY: number, toX: number, toY: number, color?: string) => void;
  /** Crystalline shatter & golden spark burst when a cascade cluster pops */
  shatterCell: (cx: number, cy: number, color?: string, count?: number) => void;
  /** Heavy molten-gold radial shockwave when a coin locks or a wild reel expands */
  coinImpact: (cx: number, cy: number, color?: string, isJackpot?: boolean) => void;
  /** Center gold/lightning fountain for Free Spins, Hold & Win, or Grand Jackpot */
  celebrationBurst: (color?: string, intensity?: number) => void;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  shape: "dot" | "shard";
  rot: number;
  vrot: number;
}

interface ShockRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
  lineWidth: number;
}

interface LightningBolt {
  points: [number, number][];
  color: string;
  life: number;
  maxLife: number;
}

function buildJaggedPoints(x1: number, y1: number, x2: number, y2: number, segments = 10): [number, number][] {
  const pts: [number, number][] = [[x1, y1]];
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const amp = Math.min(34, Math.max(12, len * 0.11));

  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const jitter = (Math.random() - 0.5) * 2 * amp * Math.sin(t * Math.PI);
    pts.push([x1 + dx * t + nx * jitter, y1 + dy * t + ny * jitter]);
  }
  pts.push([x2, y2]);
  return pts;
}

/**
 * 60fps auto-hibernating Canvas 2D VFX overlay for AAA Slots.
 * DPR-capped on mobile (1.5) for Mali-G57 smoothness; sleeps at 0% CPU whenever idle.
 */
const SlotCanvasFX = forwardRef<SlotCanvasFXHandle>((_, ref) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sparksRef = useRef<Spark[]>([]);
  const ringsRef = useRef<ShockRing[]>([]);
  const boltsRef = useRef<LightningBolt[]>([]);
  const rafRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);

  const sizeCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const parent = canvas.parentElement;
    const w = parent ? parent.clientWidth : canvas.clientWidth;
    const h = parent ? parent.clientHeight : canvas.clientHeight;
    if (w < 2 || h < 2) return null;
    const maxDpr = window.innerWidth < 768 ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const pw = Math.floor(w * dpr);
    const ph = Math.floor(h * dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  };

  const wake = () => {
    if (rafRef.current !== 0) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      sparksRef.current.length = 0;
      ringsRef.current.length = 0;
      boltsRef.current.length = 0;
      return;
    }
    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;

      const sized = sizeCanvas();
      if (!sized || !sized.ctx) {
        rafRef.current = 0;
        return;
      }
      const { ctx, w, h } = sized;
      ctx.clearRect(0, 0, w, h);

      // 1. Shockwave rings
      const rings = ringsRef.current;
      let rw = 0;
      for (let i = 0; i < rings.length; i++) {
        const ring = rings[i];
        ring.life += dt;
        if (ring.life >= ring.maxLife) continue;
        const p = ring.life / ring.maxLife;
        const ease = 1 - Math.pow(1 - p, 3);
        const curR = ring.r + (ring.maxR - ring.r) * ease;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - p);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = Math.max(1, ring.lineWidth * (1 - p * 0.6));
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, curR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        rings[rw++] = ring;
      }
      rings.length = rw;

      // 2. Electric lightning arcs
      const bolts = boltsRef.current;
      let bw = 0;
      for (let i = 0; i < bolts.length; i++) {
        const bolt = bolts[i];
        bolt.life += dt;
        if (bolt.life >= bolt.maxLife) continue;
        const p = bolt.life / bolt.maxLife;
        const flicker = Math.sin(p * Math.PI * 6) > -0.4 ? 1 : 0.45;
        const alpha = (1 - p) * flicker;
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Outer electric aura
        ctx.globalAlpha = alpha * 0.5;
        ctx.strokeStyle = bolt.color;
        ctx.lineWidth = 7;
        ctx.beginPath();
        bolt.points.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
        ctx.stroke();

        // White-hot core bolt
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = "#fffef0";
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
        bolts[bw++] = bolt;
      }
      bolts.length = bw;

      // 3. Sparks & crystalline shards
      const sparks = sparksRef.current;
      let sw = 0;
      for (let i = 0; i < sparks.length; i++) {
        const s = sparks[i];
        s.life += dt;
        if (s.life >= s.maxLife) continue;
        s.vy += s.gravity * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.rot += s.vrot * dt;
        const p = s.life / s.maxLife;
        ctx.save();
        ctx.globalAlpha = Math.max(0, s.alpha * (1 - p));
        ctx.translate(s.x, s.y);
        ctx.fillStyle = s.color;
        if (s.shape === "shard") {
          ctx.rotate(s.rot);
          ctx.beginPath();
          ctx.moveTo(0, -s.size);
          ctx.lineTo(s.size * 0.65, 0);
          ctx.lineTo(0, s.size);
          ctx.lineTo(-s.size * 0.65, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, s.size * (1 - p * 0.45), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        sparks[sw++] = s;
      }
      sparks.length = sw;

      if (rings.length === 0 && bolts.length === 0 && sparks.length === 0) {
        ctx.clearRect(0, 0, w, h);
        rafRef.current = 0;
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  useImperativeHandle(ref, () => ({
    lightningArc(fromX, fromY, toX, toY, color = "#ffd966") {
      boltsRef.current.push({
        points: buildJaggedPoints(fromX, fromY, toX, toY, 10),
        color,
        life: 0,
        maxLife: 0.44,
      });
      // Impact shockwave & sparks at destination
      ringsRef.current.push({
        x: toX,
        y: toY,
        r: 6,
        maxR: 48,
        color,
        life: 0,
        maxLife: 0.36,
        lineWidth: 3.5,
      });
      const isMobile = window.innerWidth < 768;
      const n = isMobile ? 10 : 18;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 70 + Math.random() * 190;
        sparksRef.current.push({
          x: toX,
          y: toY,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          gravity: 240,
          size: 2.5 + Math.random() * 3.5,
          color: i % 2 === 0 ? "#fff8d6" : color,
          alpha: 1,
          life: 0,
          maxLife: 0.35 + Math.random() * 0.25,
          shape: i % 3 === 0 ? "shard" : "dot",
          rot: Math.random() * 6,
          vrot: (Math.random() - 0.5) * 10,
        });
      }
      wake();
    },

    shatterCell(cx, cy, color = "#ffd966", count) {
      const isMobile = window.innerWidth < 768;
      const n = count ?? (isMobile ? 7 : 12);
      if (sparksRef.current.length > (isMobile ? 140 : 280)) return;
      ringsRef.current.push({
        x: cx,
        y: cy,
        r: 6,
        maxR: 34,
        color,
        life: 0,
        maxLife: 0.28,
        lineWidth: 2.5,
      });
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
        const sp = 60 + Math.random() * 170;
        sparksRef.current.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 40,
          gravity: 380,
          size: 3 + Math.random() * 4.5,
          color: i % 3 === 0 ? "#fff8dc" : color,
          alpha: 1,
          life: 0,
          maxLife: 0.34 + Math.random() * 0.28,
          shape: "shard",
          rot: Math.random() * 6,
          vrot: (Math.random() - 0.5) * 14,
        });
      }
      wake();
    },

    coinImpact(cx, cy, color = "#ffd966", isJackpot = false) {
      const isMobile = window.innerWidth < 768;
      ringsRef.current.push({
        x: cx,
        y: cy,
        r: 8,
        maxR: isJackpot ? 78 : 48,
        color,
        life: 0,
        maxLife: isJackpot ? 0.5 : 0.36,
        lineWidth: isJackpot ? 4.5 : 3,
      });
      const n = isJackpot ? (isMobile ? 16 : 28) : isMobile ? 9 : 16;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 80 + Math.random() * (isJackpot ? 260 : 170);
        sparksRef.current.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 50,
          gravity: 320,
          size: 2.5 + Math.random() * 4,
          color: i % 2 === 0 ? "#fff6cc" : color,
          alpha: 1,
          life: 0,
          maxLife: 0.4 + Math.random() * 0.3,
          shape: i % 2 === 0 ? "dot" : "shard",
          rot: Math.random() * 6,
          vrot: (Math.random() - 0.5) * 12,
        });
      }
      wake();
    },

    celebrationBurst(color = "#ffd966", intensity = 1) {
      const sized = sizeCanvas();
      if (!sized) return;
      const cx = sized.w * 0.5;
      const cy = sized.h * 0.45;
      const isMobile = window.innerWidth < 768;
      const n = Math.round((isMobile ? 26 : 52) * intensity);
      ringsRef.current.push({
        x: cx,
        y: cy,
        r: 18,
        maxR: Math.min(sized.w, sized.h) * 0.48,
        color,
        life: 0,
        maxLife: 0.58,
        lineWidth: 4.5,
      });
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 110 + Math.random() * 290;
        sparksRef.current.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 90,
          gravity: 340,
          size: 3 + Math.random() * 4.5,
          color: i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? color : "#f59e0b",
          alpha: 1,
          life: 0,
          maxLife: 0.55 + Math.random() * 0.45,
          shape: i % 2 === 0 ? "shard" : "dot",
          rot: Math.random() * 6,
          vrot: (Math.random() - 0.5) * 12,
        });
      }
      wake();
    },
  }));

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-30 w-full h-full"
    />
  );
});

SlotCanvasFX.displayName = "SlotCanvasFX";
export default SlotCanvasFX;
