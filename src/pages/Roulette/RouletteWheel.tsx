import React, { useEffect, useRef } from "react";
import sound from "../../services/sound";

export const EUROPEAN_WHEEL = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10,
  5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
] as const;

export const RED_SET = new Set<number>([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export function getPocketColor(n: number): "green" | "red" | "black" {
  if (n === 0) return "green";
  return RED_SET.has(n) ? "red" : "black";
}

interface RouletteWheelProps {
  spinSeq: number;
  targetNumber: number | null;
  turbo: boolean;
  onSpinComplete: () => void;
}

const SLICE = (Math.PI * 2) / 37;

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Auto-hibernating Canvas 2D Luxury European Roulette Wheel.
 * Runs at locked 60fps during spins (DPR-capped for Mali-G57) and drops to 0% CPU once settled.
 */
const RouletteWheel: React.FC<RouletteWheelProps> = ({
  spinSeq,
  targetNumber,
  turbo,
  onSpinComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wheelAngleRef = useRef<number>(0);
  const ballAngleRef = useRef<number>(-Math.PI / 2);
  const ballRadiusRatioRef = useRef<number>(0.68);
  const settledNumberRef = useRef<number | null>(null);
  const rafRef = useRef<number>(0);
  const onCompleteRef = useRef(onSpinComplete);
  onCompleteRef.current = onSpinComplete;

  const drawFrame = (highlightNum: number | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const cssSize = canvas.clientWidth || 300;
    const maxDpr = window.innerWidth < 768 ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    const pxSize = Math.max(1, Math.floor(cssSize * dpr));
    if (canvas.width !== pxSize || canvas.height !== pxSize) {
      canvas.width = pxSize;
      canvas.height = pxSize;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssSize, cssSize);

    const cx = cssSize / 2;
    const cy = cssSize / 2;
    const R = cssSize * 0.475;
    const wheelAngle = wheelAngleRef.current;

    // 1. Outer Mahogany Wood Bowl
    const woodGrad = ctx.createRadialGradient(cx, cy, R * 0.72, cx, cy, R);
    woodGrad.addColorStop(0, "#3b1c0c");
    woodGrad.addColorStop(0.55, "#5c2b12");
    woodGrad.addColorStop(0.86, "#2c1206");
    woodGrad.addColorStop(1, "#160903");
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fillStyle = woodGrad;
    ctx.fill();

    // Outer imperial gold rim
    ctx.lineWidth = Math.max(2.5, R * 0.028);
    ctx.strokeStyle = "#d4af37";
    ctx.stroke();

    // Ball track recessed groove
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.87, 0, Math.PI * 2);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255, 232, 160, 0.25)";
    ctx.stroke();

    // 8 Brass Diamond Deflectors around outer track
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const dx = cx + Math.cos(a) * R * 0.915;
      const dy = cy + Math.sin(a) * R * 0.915;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(a);
      ctx.fillStyle = "#f2cf66";
      ctx.beginPath();
      ctx.moveTo(0, -4.5);
      ctx.lineTo(3, 0);
      ctx.lineTo(0, 4.5);
      ctx.lineTo(-3, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 2. Rotating Rotor (37 European Pockets)
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(wheelAngle);

    const outerPocketR = R * 0.815;
    const numBandInnerR = R * 0.64;
    const pocketInnerR = R * 0.51;

    for (let i = 0; i < 37; i++) {
      const num = EUROPEAN_WHEEL[i];
      const start = i * SLICE - SLICE / 2;
      const end = start + SLICE;
      const color = getPocketColor(num);
      const isWinner = highlightNum !== null && num === highlightNum;

      // Colored outer number wedge
      ctx.beginPath();
      ctx.moveTo(Math.cos(start) * pocketInnerR, Math.sin(start) * pocketInnerR);
      ctx.arc(0, 0, outerPocketR, start, end);
      ctx.arc(0, 0, pocketInnerR, end, start, true);
      ctx.closePath();

      if (color === "green") {
        ctx.fillStyle = isWinner ? "#22c55e" : "#15803d";
      } else if (color === "red") {
        ctx.fillStyle = isWinner ? "#ef4444" : "#a91922";
      } else {
        ctx.fillStyle = isWinner ? "#334155" : "#111318";
      }
      ctx.fill();

      // Golden winning glow highlight
      if (isWinner) {
        ctx.strokeStyle = "#fff3b0";
        ctx.lineWidth = 2.4;
        ctx.stroke();
      } else {
        ctx.strokeStyle = "rgba(212, 175, 55, 0.62)";
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }

      // Inner pocket shadow band
      ctx.beginPath();
      ctx.arc(0, 0, numBandInnerR, start, end);
      ctx.arc(0, 0, pocketInnerR, end, start, true);
      ctx.closePath();
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fill();

      // Number label
      const mid = start + SLICE / 2;
      ctx.save();
      ctx.rotate(mid + Math.PI / 2);
      ctx.fillStyle = isWinner ? "#fff7cc" : "#f8f4e8";
      const fontSize = Math.max(8, Math.round(R * 0.072));
      ctx.font = `800 ${fontSize}px Montserrat, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(num), 0, -(outerPocketR + numBandInnerR) * 0.5);
      ctx.restore();
    }

    // Gold rings separating bands
    ctx.beginPath();
    ctx.arc(0, 0, outerPocketR, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#e8c45e";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, numBandInnerR, 0, Math.PI * 2);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(232, 196, 94, 0.7)";
    ctx.stroke();

    // Inner Cone (Dark Obsidian & Gold Sunburst)
    const coneGrad = ctx.createRadialGradient(0, 0, R * 0.06, 0, 0, pocketInnerR);
    coneGrad.addColorStop(0, "#2c2212");
    coneGrad.addColorStop(0.55, "#15100a");
    coneGrad.addColorStop(1, "#090705");
    ctx.beginPath();
    ctx.arc(0, 0, pocketInnerR, 0, Math.PI * 2);
    ctx.fillStyle = coneGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#d4af37";
    ctx.stroke();

    // Imperial 4-spoke Brass Turret
    for (let s = 0; s < 4; s++) {
      const a = (s * Math.PI) / 2;
      ctx.save();
      ctx.rotate(a);
      const spokeGrad = ctx.createLinearGradient(0, -3, pocketInnerR * 0.76, 3);
      spokeGrad.addColorStop(0, "#fff2b2");
      spokeGrad.addColorStop(0.5, "#d4af37");
      spokeGrad.addColorStop(1, "#7c5810");
      ctx.fillStyle = spokeGrad;
      ctx.fillRect(0, -2.6, pocketInnerR * 0.72, 5.2);
      // Decorative knob tip
      ctx.beginPath();
      ctx.arc(pocketInnerR * 0.72, 0, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Center Crown Finial
    const finialGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, R * 0.14);
    finialGrad.addColorStop(0, "#fff8d6");
    finialGrad.addColorStop(0.5, "#d4af37");
    finialGrad.addColorStop(1, "#6b4a0c");
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.135, 0, Math.PI * 2);
    ctx.fillStyle = finialGrad;
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = "#fff2c2";
    ctx.stroke();

    ctx.restore();

    // 3. Ivory Ball with subtle drop shadow & specular glint
    const br = R * ballRadiusRatioRef.current;
    const bx = cx + Math.cos(ballAngleRef.current) * br;
    const by = cy + Math.sin(ballAngleRef.current) * br;
    const ballSize = Math.max(4.5, R * 0.044);

    ctx.beginPath();
    ctx.arc(bx + 1.5, by + 2, ballSize, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fill();

    const ballGrad = ctx.createRadialGradient(
      bx - ballSize * 0.32,
      by - ballSize * 0.32,
      ballSize * 0.1,
      bx,
      by,
      ballSize
    );
    ballGrad.addColorStop(0, "#ffffff");
    ballGrad.addColorStop(0.65, "#f5ecd7");
    ballGrad.addColorStop(1, "#9ca3af");
    ctx.beginPath();
    ctx.arc(bx, by, ballSize, 0, Math.PI * 2);
    ctx.fillStyle = ballGrad;
    ctx.fill();
  };

  // Initial static render + resize sync
  useEffect(() => {
    drawFrame(settledNumberRef.current);
    const onResize = () => drawFrame(settledNumberRef.current);
    window.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.removeEventListener("resize", onResize);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Trigger physics spin whenever spinSeq increments with a valid targetNumber
  useEffect(() => {
    if (spinSeq === 0 || targetNumber === null) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    settledNumberRef.current = null;
    const pocketIdx = EUROPEAN_WHEEL.indexOf(targetNumber as (typeof EUROPEAN_WHEEL)[number]);
    if (pocketIdx === -1) return;

    const duration = turbo ? 1650 : 3700;
    const startTime = performance.now();
    const startWheel = wheelAngleRef.current;
    // Wheel spins ~2.5 full turns clockwise
    const wheelDelta = Math.PI * 2 * (turbo ? 1.8 : 2.8) + Math.random() * 0.8;
    const finalWheel = startWheel + wheelDelta;

    // Exact world angle of target pocket center when wheel finishes
    const finalPocketAngle = finalWheel + pocketIdx * SLICE;
    // Ball spins ~5-7 full turns COUNTER-clockwise and lands dead center on finalPocketAngle
    const startBall = ballAngleRef.current;
    const fullBackTurns = Math.PI * 2 * (turbo ? 4 : 7);
    // Align modular angle so ball always travels counter-clockwise smoothly to finalPocketAngle
    const normStart = ((startBall % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const normFinal = ((finalPocketAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    let diff = normFinal - normStart;
    if (diff > 0) diff -= Math.PI * 2;
    const finalBall = startBall + diff - fullBackTurns;

    let lastFretTick = 0;
    let landedSoundFired = false;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / duration);

      // Rotor smooth deceleration
      wheelAngleRef.current = startWheel + wheelDelta * easeOutCubic(t);

      // Ball smooth deceleration + radial drop from wood track (0.87) into pocket trough (0.58)
      const ballP = easeOutQuart(t);
      const rawBallAngle = startBall + (finalBall - startBall) * ballP;

      let rRatio = 0.87;
      let bounceOffset = 0;
      if (t > 0.62) {
        const dropT = Math.min(1, (t - 0.62) / 0.28);
        const bounce = dropT < 1 ? Math.abs(Math.sin(dropT * Math.PI * 2.5)) * (1 - dropT) * 0.055 : 0;
        rRatio = 0.87 - (0.87 - 0.585) * easeOutCubic(dropT) + bounce;
        if (dropT < 1) {
          bounceOffset = Math.sin(dropT * Math.PI * 4) * (1 - dropT) * 0.045;
        }
      }

      // Once settled (>0.9), lock ball rigidly inside the rotating target pocket!
      if (t >= 0.9) {
        const lockBlend = (t - 0.9) / 0.1;
        const currentPocketWorld = wheelAngleRef.current + pocketIdx * SLICE;
        const deltaToPocket = Math.atan2(
          Math.sin(currentPocketWorld - rawBallAngle),
          Math.cos(currentPocketWorld - rawBallAngle)
        );
        ballAngleRef.current = rawBallAngle + deltaToPocket * lockBlend;
        rRatio = 0.585;
        if (!landedSoundFired) {
          landedSoundFired = true;
          sound.play("rouletteLand");
        }
      } else {
        ballAngleRef.current = rawBallAngle + bounceOffset;
        // Subtle fret tick sound proportional to relative speed
        const relFrets = Math.floor(Math.abs(ballAngleRef.current - wheelAngleRef.current) / SLICE);
        if (relFrets !== lastFretTick && t < 0.88) {
          lastFretTick = relFrets;
          if (t > 0.5 || relFrets % 3 === 0) {
            sound.play("rouletteTick", Math.floor((1 - t) * 8));
          }
        }
      }

      ballRadiusRatioRef.current = rRatio;
      drawFrame(t >= 0.96 ? targetNumber : null);

      if (t < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        settledNumberRef.current = targetNumber;
        ballAngleRef.current = wheelAngleRef.current + pocketIdx * SLICE;
        ballRadiusRatioRef.current = 0.585;
        drawFrame(targetNumber);
        rafRef.current = 0;
        onCompleteRef.current();
      }
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [spinSeq, targetNumber, turbo]);

  return (
    <div className="relative flex items-center justify-center w-[264px] h-[264px] sm:w-[320px] sm:h-[320px] md:w-[350px] md:h-[350px] mx-auto select-none">
      {/* Zero-blur radial golden halo */}
      <div
        aria-hidden="true"
        className="absolute -inset-5 rounded-full pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(212,175,55,0.22) 0%, rgba(185,28,28,0.08) 52%, transparent 72%)",
        }}
      />
      <canvas
        ref={canvasRef}
        className="relative z-10 w-full h-full drop-shadow-[0_18px_32px_rgba(0,0,0,0.85)]"
      />
    </div>
  );
};

export default RouletteWheel;
