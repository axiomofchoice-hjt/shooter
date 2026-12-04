/** Circular cooperative-funnel drone visuals. */

import { TAU, withAlpha } from '../core/math';
import type { GameWorld } from '../core/world';
import { SECONDARIES } from '../secondaries';

export function drawCoopDrone(world: GameWorld) {
  const drone = world.coopDrone;
  if (!drone || world.player.dead) return;
  if (world.player.secondary !== 'coop') return;

  const ctx = world.ctx;
  const player = world.player;
  const color = SECONDARIES.coop.color;
  const time = world.ambientTime;
  const bob = Math.sin(time * 3.1 + drone.seed) * 2;
  const x = drone.x;
  const y = drone.y + bob;

  // Faint tether, matching the other escorts.
  const dx = x - player.x;
  const dy = y - player.y;
  const link = Math.hypot(dx, dy);
  if (link < 380) {
    const fade = 1 - link / 380;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = withAlpha(color, 0.05 + fade * 0.08);
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 8]);
    ctx.lineDashOffset = -time * 22;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x, y);

  // Soft round halo.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 18);
  glow.addColorStop(0, withAlpha(color, 0.35));
  glow.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 18, 0, TAU);
  ctx.fill();
  ctx.restore();

  // Round hull.
  ctx.fillStyle = 'rgba(7, 14, 18, 0.96)';
  ctx.strokeStyle = withAlpha(color, 0.95);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 9, 0, TAU);
  ctx.fill();
  ctx.stroke();

  // Inner core and a slow rotating orbit ring: entirely circular, no fins.
  ctx.fillStyle = withAlpha(color, 0.22);
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = withAlpha(color, 0.95);
  ctx.beginPath();
  ctx.arc(0, 0, 2.2, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = withAlpha(color, 0.5);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 12, time * 1.8, time * 1.8 + 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 12, time * 1.8 + Math.PI, time * 1.8 + Math.PI + 1.5);
  ctx.stroke();

  // Muzzle flash in the direction of the last answer.
  if (drone.muzzle > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = withAlpha('#ffffff', 0.8 * (drone.muzzle / 0.08));
    ctx.beginPath();
    ctx.arc(Math.cos(drone.angle) * 10, Math.sin(drone.angle) * 10, 2.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}
