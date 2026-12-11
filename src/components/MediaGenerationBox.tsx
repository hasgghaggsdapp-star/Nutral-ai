import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Download, Film, Image as ImageIcon } from 'lucide-react';
import type { GeneratedMediaItem } from '../types/app';

interface MediaGenerationBoxProps {
  kind: 'image' | 'video';
  prompt: string;
  isGenerating: boolean;
  media?: GeneratedMediaItem;
  error?: string | null;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  hue: 'white' | 'blue' | 'cyan';
  phase: number;
}

export const MediaGenerationBox: React.FC<MediaGenerationBoxProps> = ({
  kind,
  prompt,
  isGenerating,
  media,
  error,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSec(0);
      return;
    }
    const start = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - start) / 1000));
    }, 250);
    return () => window.clearInterval(timer);
  }, [isGenerating]);

  // Moving luminous particles canvas animation while generating media
  useEffect(() => {
    if (!isGenerating) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 480;
    const height = 270;
    canvas.width = width;
    canvas.height = height;

    const hues: Particle['hue'][] = ['white', 'blue', 'cyan'];
    const particles: Particle[] = Array.from({ length: 78 }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.9,
      vy: (Math.random() - 0.5) * 0.9 - 0.15,
      radius: 1 + Math.random() * 2.4,
      alpha: 0.25 + Math.random() * 0.65,
      hue: hues[idx % hues.length],
      phase: Math.random() * Math.PI * 2,
    }));

    let rafId = 0;
    let tick = 0;

    const renderFrame = () => {
      tick += 0.025;
      ctx.fillStyle = 'rgba(7, 7, 10, 0.28)';
      ctx.fillRect(0, 0, width, height);

      // Subtle drifting radial aurora core
      const gx = width * 0.5 + Math.cos(tick * 0.8) * 65;
      const gy = height * 0.5 + Math.sin(tick * 0.65) * 35;
      const grad = ctx.createRadialGradient(gx, gy, 10, gx, gy, 190);
      grad.addColorStop(0, 'rgba(59, 130, 246, 0.20)');
      grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.06)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      for (const p of particles) {
        const swirl = Math.sin(tick + p.phase) * 0.22;
        p.x += p.vx + swirl;
        p.y += p.vy + Math.cos(tick * 0.9 + p.phase) * 0.18;

        if (p.x < -8) p.x = width + 8;
        if (p.x > width + 8) p.x = -8;
        if (p.y < -8) p.y = height + 8;
        if (p.y > height + 8) p.y = -8;

        const twinkle = 0.5 + 0.5 * Math.sin(tick * 2.2 + p.phase);
        const alpha = p.alpha * (0.45 + twinkle * 0.55);

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        if (p.hue === 'blue') {
          ctx.fillStyle = `rgba(96, 165, 250, ${alpha.toFixed(2)})`;
        } else if (p.hue === 'cyan') {
          ctx.fillStyle = `rgba(186, 230, 253, ${alpha.toFixed(2)})`;
        } else {
          ctx.fillStyle = `rgba(250, 250, 250, ${alpha.toFixed(2)})`;
        }
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    ctx.fillStyle = '#07070a';
    ctx.fillRect(0, 0, width, height);
    rafId = window.requestAnimationFrame(renderFrame);

    return () => window.cancelAnimationFrame(rafId);
  }, [isGenerating]);

  if (error && !isGenerating && !media) {
    return (
      <div className="my-2 rounded-2xl border border-red-900/70 bg-zinc-950 p-4 text-xs text-red-300 flex items-start gap-2.5 max-w-lg">
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" />
        <div>
          <p className="font-semibold text-red-200">
            {kind === 'video' ? 'Video generation paused' : 'Image generation paused'}
          </p>
          <p className="mt-1 text-red-300/90 leading-relaxed">{error}</p>
        </div>
      </div>
    );
  }

  if (isGenerating) {
    return (
      <div
        data-testid="media-particle-box"
        className="my-2 w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden"
      >
        <div className="relative aspect-[16/10] w-full bg-[#07070a]">
          <canvas
            ref={canvasRef}
            className="w-full h-full block"
            aria-label={`Generating ${kind} with animated particles`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/30 pointer-events-none" />
          <div className="absolute top-3 left-3.5 right-3.5 flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-zinc-100">
              {kind === 'video' ? (
                <Film className="w-3.5 h-3.5 text-blue-400" />
              ) : (
                <ImageIcon className="w-3.5 h-3.5 text-blue-400" />
              )}
              <span>{kind === 'video' ? 'Synthesizing 720p video...' : 'Generating image...'}</span>
            </span>
            <span className="font-mono text-[11px] text-zinc-400 tabular-nums">{elapsedSec}s</span>
          </div>
          <div className="absolute bottom-3 left-3.5 right-3.5">
            <p className="text-xs text-zinc-300 line-clamp-2">{prompt}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!media) return null;

  return (
    <div className="my-2 w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
      <div className="bg-black flex items-center justify-center">
        {media.kind === 'video' ? (
          <video
            src={media.dataUrl}
            controls
            autoPlay
            loop
            playsInline
            className="w-full max-h-[420px] object-contain"
          />
        ) : (
          <img
            src={media.dataUrl}
            alt={media.prompt || 'Generated image'}
            referrerPolicy="no-referrer"
            className="w-full max-h-[460px] object-contain"
          />
        )}
      </div>
      <div className="px-4 py-2.5 border-t border-zinc-800 flex items-center justify-between gap-3 bg-zinc-950">
        <span className="text-xs text-zinc-400 truncate">{media.prompt}</span>
        <a
          href={media.dataUrl}
          download={`nutral-${media.kind}-${Date.now()}.${media.kind === 'video' ? 'mp4' : 'png'}`}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-zinc-200 hover:text-white bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download</span>
        </a>
      </div>
    </div>
  );
};
