/** Phantom module decoy: a spectral copy of the ship with a target ring. */

import { TAU, withAlpha } from '../core/math';
import type { GameWorld } from '../core/world';
import { PHANTOM_COLOR, PHANTOM_RADIUS } from '../modules';

export function drawPhantom(world: GameWorld) {
  const phantom = world.phantom;
  if (!phantom) return;
  const ctx = world.ctx;
  const time = world.ambientTime;
  const flicker = 0.74 + Math.sin(time * 4.2 + phantom.corner) * 0.08;
  const breathe = 0.5 + 0.5 * Math.sin(time * 2.4 + phantom.corner * 1.7);

  ctx.save();
  ctx.translate(phantom.x, phantom.y);

  // Ground shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 20, 8, 0, 0, TAU);
  ctx.fill();

  // Soft violet aura.
  const aura = ctx.createRadialGradient(0, 0, 5, 0, 0, 48);
  aura.addColorStop(0, withAlpha(PHANTOM_COLOR, 0.2 * flicker));
  aura.addColorStop(1, withAlpha(PHANTOM_COLOR, 0));
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, 48, 0, TAU);
  ctx.fill();

  // Slowly counter-rotating dashed ring: it reads as a target, not a hull.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = withAlpha(PHANTOM_COLOR, 0.2 + breathe * 0.1);
  ctx.lineWidth = 1.2;
  ctx.setLineDash([7, 8]);
  ctx.lineDashOffset = -time * 16;
  ctx.beginPath();
  ctx.arc(0, 0, 29, 0, TAU);
  ctx.stroke();
  ctx.restore();

  // Spectral ship, drawn like the player's hull but hollow and translucent.
  ctx.save();
  ctx.rotate(phantom.angle);
  ctx.globalAlpha = flicker;

  ctx.fillStyle = 'rgba(24, 16, 42, 0.72)';
  ctx.strokeStyle = withAlpha(PHANTOM_COLOR, 0.9);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, PHANTOM_RADIUS, 0, TAU);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = withAlpha(PHANTOM_COLOR, 0.16);
  ctx.strokeStyle = withAlpha(PHANTOM_COLOR, 0.66);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(2, -5, 25, 10, 3);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-6, -10);
  ctx.lineTo(-20, -16);
  ctx.lineTo(-14, -3);
  ctx.closePath();
  ctx.moveTo(-6, 10);
  ctx.lineTo(-20, 16);
  ctx.lineTo(-14, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = withAlpha(PHANTOM_COLOR, 0.42);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, TAU);
  ctx.stroke();

  ctx.fillStyle = withAlpha('#f4eaff', 0.8);
  ctx.beginPath();
  ctx.arc(0, 0, 4.6, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Flash when it soaks a shot.
  if (phantom.hitFlash > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = withAlpha('#ffffff', phantom.hitFlash * 0.5);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 32 + (1 - phantom.hitFlash) * 22, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = withAlpha(PHANTOM_COLOR, phantom.hitFlash * 0.6);
    ctx.beginPath();
    ctx.arc(0, 0, 24 + (1 - phantom.hitFlash) * 12, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}
