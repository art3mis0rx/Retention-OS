import { useEffect, useRef } from 'react';

interface ConfettiBurstProps {
  triggerId: number;
  onComplete?: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  color: string;
  shape: 'rect' | 'ribbon' | 'circle';
  rotation: number;
  vRotation: number;
  tilt: number;
  vTilt: number;
  swayPhase: number;
  swaySpeed: number;
  gravity: number;
  drag: number;
  opacity: number;
  delayMs: number;
}

const CONFETTI_COLORS = [
  '#f0a8d0', // rose
  '#a4b9ff', // periwinkle
  '#8ee0a3', // emerald
  '#f5c97a', // gold
  '#ffffff', // crisp highlight
];

function rand(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

function createBurstParticles(width: number, height: number): Particle[] {
  const particles: Particle[] = [];
  const shapes: Particle['shape'][] = ['rect', 'ribbon', 'circle'];

  const spawnCannon = (
    originX: number,
    originY: number,
    angleMinDeg: number,
    angleMaxDeg: number,
    count: number,
    delayMs: number,
    speedMin: number,
    speedMax: number,
  ) => {
    for (let i = 0; i < count; i++) {
      const angle = (rand(angleMinDeg, angleMaxDeg) * Math.PI) / 180;
      const speed = rand(speedMin, speedMax);
      const shape = shapes[Math.floor(Math.random() * shapes.length)];
      particles.push({
        x: originX + rand(-18, 18),
        y: originY + rand(-12, 12),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        w: shape === 'ribbon' ? rand(4, 6) : shape === 'circle' ? rand(5, 8) : rand(7, 11),
        h: shape === 'ribbon' ? rand(12, 18) : shape === 'circle' ? rand(5, 8) : rand(5, 8),
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        shape,
        rotation: rand(0, Math.PI * 2),
        vRotation: rand(-0.14, 0.14),
        tilt: rand(0, Math.PI * 2),
        vTilt: rand(0.08, 0.2),
        swayPhase: rand(0, Math.PI * 2),
        swaySpeed: rand(0.04, 0.09),
        gravity: rand(0.24, 0.36),
        drag: rand(0.975, 0.988),
        opacity: 1,
        delayMs,
      });
    }
  };

  const compact = width < 640;
  const sideCount = compact ? 38 : 54;
  const topCount = compact ? 28 : 42;
  const cannonSpeedMax = compact ? 16 : 20;

  // Left angled celebration cannon
  spawnCannon(width * 0.12, height * 0.78, -82, -38, sideCount, 0, 11, cannonSpeedMax);
  // Right angled celebration cannon
  spawnCannon(width * 0.88, height * 0.78, -142, -98, sideCount, 40, 11, cannonSpeedMax);
  // Center celebratory burst slightly staggered
  spawnCannon(width * 0.5, height * 0.32, -165, -15, topCount, 180, 5, 13);

  return particles;
}

export function ConfettiBurst({ triggerId, onComplete }: ConfettiBurstProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (triggerId <= 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      onComplete?.();
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const particles = createBurstParticles(width, height);
    const startTime = performance.now();
    const fadeStartMs = 2400;
    const maxDurationMs = 3600;
    let lastTime = startTime;
    let rafId = 0;

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const dt = Math.min(32, now - lastTime) / 16.667; // normalized to 60fps
      lastTime = now;

      ctx.clearRect(0, 0, width, height);

      let aliveCount = 0;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (elapsed < p.delayMs) {
          aliveCount += 1;
          continue;
        }

        const dragFactor = Math.pow(p.drag, dt);
        p.vx *= dragFactor;
        p.vy = p.vy * dragFactor + p.gravity * dt;
        p.swayPhase += p.swaySpeed * dt;
        p.x += (p.vx + Math.sin(p.swayPhase) * 0.45) * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRotation * dt;
        p.tilt += p.vTilt * dt;

        if (elapsed > fadeStartMs) {
          const fadeProgress = (elapsed - fadeStartMs) / (maxDurationMs - fadeStartMs);
          p.opacity = Math.max(0, 1 - fadeProgress);
        }

        if (p.opacity <= 0.01 || p.y > height + 40) {
          continue;
        }

        aliveCount += 1;
        ctx.save();
        ctx.globalAlpha = p.opacity;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const scaleY = Math.max(0.2, Math.abs(Math.cos(p.tilt)));
          ctx.scale(1, scaleY);
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }

        ctx.restore();
      }

      if (aliveCount > 0 && elapsed < maxDurationMs) {
        rafId = window.requestAnimationFrame(animate);
      } else {
        ctx.clearRect(0, 0, width, height);
        onComplete?.();
      }
    };

    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [triggerId, onComplete]);

  if (triggerId <= 0) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[70] pointer-events-none"
    />
  );
}
