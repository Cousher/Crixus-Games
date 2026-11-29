import { useEffect, useRef } from "react";

// Global emitter to trigger the rain from anywhere in the app without prop drilling
class RainEmitter {
  listeners: ((amount: number) => void)[] = [];
  subscribe(fn: (amount: number) => void) {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }
  trigger(amount = 50) {
    this.listeners.forEach((fn) => fn(amount));
  }
}
export const coinRainEmitter = new RainEmitter();

interface CoinParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravity: number;
  radius: number;
  flip: number;
  flipSpeed: number;
  tilt: number;
  tiltSpeed: number;
  delay: number;
  alpha: number;
}

/**
 * High-performance auto-hibernating Canvas 2D Roman Gold Coin Rain.
 * Replaces 80-120 simultaneous 3D Framer Motion DOM nodes with a single DPR-capped
 * canvas loop that sleeps at 0% CPU whenever no coins are active.
 */
const CoinRain = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const coinsRef = useRef<CoinParticle[]>([]);
  const rafRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sizeCanvas = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const maxDpr = w < 768 ? 1.5 : 2;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawCoin = (c: CoinParticle) => {
      const cosFlip = Math.cos(c.flip);
      const widthScale = Math.max(0.14, Math.abs(cosFlip));
      const r = c.radius;

      ctx.save();
      ctx.globalAlpha = c.alpha;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.tilt);

      // Thin metallic edge thickness when spinning sideways
      if (widthScale < 0.85) {
        ctx.fillStyle = "#8a6212";
        ctx.beginPath();
        ctx.ellipse(2.2 * (cosFlip >= 0 ? 1 : -1), 0, r * widthScale, r, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.scale(widthScale, 1);

      // Outer radiant gold face
      const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.1, 0, 0, r);
      grad.addColorStop(0, "#fff8d6");
      grad.addColorStop(0.45, "#ffd966");
      grad.addColorStop(0.82, "#d49b1e");
      grad.addColorStop(1, "#7c560d");

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Bright imperial rim
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = "#fff4bd";
      ctx.stroke();

      // Inner engraved ring
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(122, 82, 10, 0.55)";
      ctx.stroke();

      // Crisp embossed "$" emblem
      if (widthScale > 0.35) {
        ctx.fillStyle = "#5c3f08";
        ctx.font = `900 ${Math.round(r * 1.08)}px Montserrat, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("$", 0, 1);
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;

      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      const list = coinsRef.current;
      let writeIdx = 0;

      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c.delay > 0) {
          c.delay -= dt;
          list[writeIdx++] = c;
          continue;
        }

        c.vy += c.gravity * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.flip += c.flipSpeed * dt;
        c.tilt += c.tiltSpeed * dt;

        // Smooth fade out near bottom of screen
        if (c.y > h * 0.82) {
          c.alpha = Math.max(0, 1 - (c.y - h * 0.82) / (h * 0.24));
        }

        if (c.y < h + 40 && c.alpha > 0.02) {
          drawCoin(c);
          list[writeIdx++] = c;
        }
      }

      list.length = writeIdx;

      if (list.length === 0) {
        ctx.clearRect(0, 0, w, h);
        canvas.style.display = "none";
        rafRef.current = 0;
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    const wakeLoop = () => {
      if (rafRef.current !== 0) return;
      sizeCanvas();
      canvas.style.display = "block";
      lastTimeRef.current = performance.now();
      rafRef.current = requestAnimationFrame(tick);
    };

    const onResize = () => {
      if (rafRef.current !== 0) sizeCanvas();
    };
    window.addEventListener("resize", onResize, { passive: true });

    const unsubscribe = coinRainEmitter.subscribe((rawAmount) => {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

      const w = window.innerWidth;
      const isMobile = w < 768;
      // Keep canvas silky 60fps even on stacked Big Win triggers on mid-range Android GPUs
      const cap = isMobile ? 48 : 110;
      const count = Math.min(rawAmount, cap);
      const maxTotal = isMobile ? 72 : 160;

      for (let i = 0; i < count; i++) {
        if (coinsRef.current.length >= maxTotal) break;
        coinsRef.current.push({
          x: Math.random() * w,
          y: -26 - Math.random() * 60,
          vx: (Math.random() - 0.5) * (isMobile ? 90 : 140),
          vy: 140 + Math.random() * 190,
          gravity: 540 + Math.random() * 340,
          radius: (isMobile ? 11 : 13) + Math.random() * 6,
          flip: Math.random() * Math.PI * 2,
          flipSpeed: 7 + Math.random() * 7,
          tilt: Math.random() * Math.PI * 2,
          tiltSpeed: (Math.random() - 0.5) * 4.5,
          delay: Math.random() * 0.65,
          alpha: 1,
        });
      }

      wakeLoop();
    });

    return () => {
      unsubscribe();
      window.removeEventListener("resize", onResize);
      if (rafRef.current !== 0) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{ display: "none" }}
      className="pointer-events-none fixed inset-0 z-[9999] w-full h-full"
    />
  );
};

export default CoinRain;
