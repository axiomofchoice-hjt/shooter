/** Portal, pickups, range rings, bomber shadows and fire rings. */

import { GOLD_DROP, PORTAL_RADIUS } from '../core/config';
import { PORTAL_ROOM, PORTAL_X, PORTAL_Y, isCurrentOrAdjacent, roomAtPoint } from '../core/dungeon';
import { ENEMY_DEFS } from '../core/enemyDefs';
import { TAU, clamp, withAlpha } from '../core/math';
import type { Mine, Pickup } from '../core/entities';
import type { GameWorld } from '../core/world';
import { pickupColor } from '../systems/pickups';
import { portalUnlocked } from '../systems/world';
import { WEAPONS } from '../weapons';
import { moduleRangeBonus } from '../modules';

/**
 * Faint ring for the equipped weapon's maximum range. Range-limited weapons
 * (seeker, flamer, bubble) draw it; the rest draw nothing.
 */
export function drawWeaponRange(world: GameWorld) {
  const spec = WEAPONS[world.player.weapon];
  if (world.player.dead) return;
  const ctx = world.ctx;
  const player = world.player;
  const breathe = 0.5 + Math.sin(world.ambientTime * 2.2) * 0.5;

  // The impact cannon has a range for auto-aim only; its rectangle is not
  // telegraphed on the floor.
  const baseRange = spec.range;
  if (spec.ram || !baseRange) return;
  const range = baseRange + moduleRangeBonus(player.modules);
  ctx.save();
  ctx.fillStyle = withAlpha(spec.color, 0.025);
  ctx.strokeStyle = withAlpha(spec.color, 0.2 + breathe * 0.08);
  ctx.lineWidth = 2 / world.zoom;
  ctx.setLineDash([12, 14]);
  ctx.lineDashOffset = -world.ambientTime * 16;
  ctx.beginPath();
  ctx.arc(player.x, player.y, range, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Ground layer of the carpet bomber: the call-in corridor and the plane's
 * shadow. The plane itself is drawn above everyone in drawBombers.
 */
export function drawBomberShadows(world: GameWorld) {
  if (!world.bombers.length) return;
  const ctx = world.ctx;
  for (const bomber of world.bombers) {
    const travelled = Math.max(
      0,
      (bomber.elapsed - bomber.callIn) * bomber.speed,
    );
    const x = bomber.startX + bomber.dirX * travelled;
    const y = bomber.startY + bomber.dirY * travelled;

    if (bomber.elapsed < bomber.callIn) {
      // Dashed corridor before the plane arrives, so the run is telegraphed.
      const angle = Math.atan2(bomber.dirY, bomber.dirX);
      ctx.save();
      ctx.strokeStyle = withAlpha(bomber.color, 0.32);
      ctx.lineWidth = 2 / world.zoom;
      ctx.setLineDash([18, 12]);
      ctx.lineDashOffset = -world.ambientTime * 44;
      ctx.beginPath();
      ctx.moveTo(bomber.startX, bomber.startY);
      ctx.lineTo(bomber.endX, bomber.endY);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let d = 150; d < bomber.length; d += 190) {
        const px = bomber.startX + bomber.dirX * d;
        const py = bomber.startY + bomber.dirY * d;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.strokeStyle = withAlpha(bomber.color, 0.5);
        ctx.lineWidth = 2 / world.zoom;
        ctx.beginPath();
        ctx.moveTo(-6, -6);
        ctx.lineTo(2, 0);
        ctx.lineTo(-6, 6);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    } else if (travelled <= bomber.length) {
      ctx.save();
      ctx.translate(x + 10, y + 16);
      ctx.rotate(Math.atan2(bomber.dirY, bomber.dirX));
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 23, 8, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }
}

/** Burning rings left by airstrike bombs: floor layer, under the enemies. */
/**
 * Mine layer: before a mine surfaces its spot is marked by a short line that
 * slides from the impact point to where the mine will appear — a moving hint,
 * not a collision surface. Once the mine surfaces the line is gone for good;
 * only the mine body and its trigger circle remain.
 */
export function drawMines(world: GameWorld) {
  if (!world.mines.length) return;
  const ctx = world.ctx;
  ctx.save();
  ctx.lineCap = 'round';
  for (const mine of world.mines) {
    if (!mine.surfaced) {
      drawMineWindup(world, mine);
      continue;
    }
    const remaining = mine.delay + mine.life - mine.age;
    drawMineBody(world, mine, clamp(remaining, 0, 0.4) / 0.4);
  }
  ctx.restore();
}

/** Moving hint while the mine has not surfaced yet: no mine, just a line. */
function drawMineWindup(world: GameWorld, mine: Mine) {
  const ctx = world.ctx;
  const dx = mine.x - mine.originX;
  const dy = mine.y - mine.originY;
  const distance = Math.hypot(dx, dy);
  if (distance < 1) return;
  const dirX = dx / distance;
  const dirY = dy / distance;
  // Each spot gets its own phase, so the five lines do not slide in lockstep.
  const phase = (mine.age / Math.max(0.001, mine.delay) + (mine.seed % 1)) % 1;
  const headX = mine.originX + dirX * distance * phase;
  const headY = mine.originY + dirY * distance * phase;
  const tailLength = 22;
  const tailX = headX - dirX * tailLength;
  const tailY = headY - dirY * tailLength;
  const alpha = 0.2 + 0.65 * Math.sin(Math.PI * phase);

  const grad = ctx.createLinearGradient(tailX, tailY, headX, headY);
  grad.addColorStop(0, withAlpha(mine.color, 0));
  grad.addColorStop(1, withAlpha(mine.color, alpha));
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(tailX, tailY);
  ctx.lineTo(headX, headY);
  ctx.stroke();
  ctx.fillStyle = withAlpha('#ffffff', alpha);
  ctx.beginPath();
  ctx.arc(headX, headY, 2, 0, TAU);
  ctx.fill();

  // Faint target dot at the spot the line is heading for.
  const breathe = 0.5 + Math.sin(world.ambientTime * 10 + mine.seed) * 0.5;
  const targetAlpha = (0.2 + breathe * 0.35) * clamp(mine.age / 0.15, 0, 1);
  ctx.strokeStyle = withAlpha(mine.color, targetAlpha);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(mine.x, mine.y, 3 + breathe * 1.5, 0, TAU);
  ctx.stroke();
}

/** Surfaced mine: body, trigger circle and the one-shot pop-out ring. */
function drawMineBody(world: GameWorld, mine: Mine, fade: number) {
  const ctx = world.ctx;
  const time = world.ambientTime;
  const since = mine.age - mine.delay;
  const rise = clamp(since / 0.16, 0, 1);
  const pulse = 0.5 + Math.sin(time * 6 + mine.seed) * 0.5;

  // Trigger circle: the only ring left once the mine is on the ground.
  ctx.strokeStyle = withAlpha(mine.color, 0.16 + pulse * 0.12);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(mine.x, mine.y, mine.triggerRadius, 0, TAU);
  ctx.stroke();

  const lift = 2 * rise;
  ctx.save();
  ctx.translate(mine.x, mine.y);
  ctx.fillStyle = `rgba(8, 20, 14, ${0.75 * fade})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, mine.radius * 1.15, mine.radius * 0.8, 0, 0, TAU);
  ctx.fill();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = withAlpha(mine.color, (0.55 + pulse * 0.3) * fade);
  ctx.beginPath();
  ctx.arc(0, -lift, mine.radius * (0.55 + rise * 0.45), 0, TAU);
  ctx.fill();
  ctx.strokeStyle = withAlpha('#ffffff', 0.7 * fade);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, -lift, mine.radius * 1.1, 0, TAU);
  ctx.stroke();
  ctx.restore();

  // One-shot surfacing ring as the mine pops out of the floor.
  if (since < 0.3) {
    const t = clamp(since / 0.3, 0, 1);
    ctx.strokeStyle = withAlpha(mine.color, (1 - t) * 0.7);
    ctx.lineWidth = 2 * (1 - t) + 0.5;
    ctx.beginPath();
    ctx.arc(mine.x, mine.y, mine.radius + t * 18, 0, TAU);
    ctx.stroke();
  }
}

export function drawFireRings(world: GameWorld) {
  if (!world.fireRings.length) return;
  const ctx = world.ctx;
  ctx.save();
  // Scorch base in normal blending, then the fire itself additively.
  for (const ring of world.fireRings) {
    const fade = Math.min(1, ring.life / 0.55);
    ctx.fillStyle = `rgba(26, 10, 4, ${0.17 * fade})`;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.radius * 0.92, 0, TAU);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'lighter';
  for (const ring of world.fireRings) {
    const fade = Math.min(1, ring.life / 0.55);
    const pulse = ring.pulse;
    const flicker =
      1 + Math.sin(world.ambientTime * 7 + ring.seed) * 0.035 + pulse * 0.05;
    const radius = ring.radius * flicker;
    const gradient = ctx.createRadialGradient(
      ring.x,
      ring.y,
      radius * 0.2,
      ring.x,
      ring.y,
      radius,
    );
    gradient.addColorStop(0, 'rgba(255, 120, 30, 0)');
    gradient.addColorStop(0.55, 'rgba(255, 90, 20, 0)');
    gradient.addColorStop(
      0.8,
      withAlpha(
        ring.hostile ? ring.color : '#ff5a1f',
        (0.1 + pulse * 0.06) * fade,
      ),
    );
    gradient.addColorStop(
      0.93,
      withAlpha('#ffb347', (0.3 + pulse * 0.08) * fade),
    );
    gradient.addColorStop(1, 'rgba(255, 180, 70, 0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, radius, 0, TAU);
    ctx.fill();

    // Uneven burning rim instead of a perfect circle.
    const steps = 28;
    ctx.strokeStyle = withAlpha('#ffcf6b', (0.55 + pulse * 0.25) * fade);
    ctx.lineWidth = 2 + pulse * 1.4;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const angle = (i / steps) * TAU;
      const wobble =
        1 +
        Math.sin(angle * 5 + world.ambientTime * 9 + ring.seed) * 0.035 +
        Math.sin(angle * 9 - world.ambientTime * 6) * 0.018;
      const r = radius * 0.94 * wobble;
      const px = ring.x + Math.cos(angle) * r;
      const py = ring.y + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.restore();

  // Hostile fire gets a red dashed boundary in normal blending: it burns the
  // player, while the airstrike's own rings only burn enemies.
  if (!world.fireRings.some((ring) => ring.hostile)) return;
  ctx.save();
  for (const ring of world.fireRings) {
    if (!ring.hostile) continue;
    const fade = Math.min(1, ring.life / 0.55);
    ctx.strokeStyle = withAlpha('#ff4a24', (0.35 + ring.pulse * 0.3) * fade);
    ctx.lineWidth = 1.4 / world.zoom;
    ctx.setLineDash([7 / world.zoom, 9 / world.zoom]);
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.radius * 1.06, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPortal(world: GameWorld) {
  if (world.mode !== 'dungeon') return;
  if (!isCurrentOrAdjacent(world.roomIndex, PORTAL_ROOM)) return;
  const ctx = world.ctx;
  const active = portalUnlocked(world);
  const t = world.ambientTime;
  const color = active ? '#c08bff' : '#6b6485';

  ctx.save();
  ctx.translate(PORTAL_X, PORTAL_Y);

  ctx.fillStyle = active ? 'rgba(90, 50, 150, 0.16)' : 'rgba(40, 36, 60, 0.2)';
  ctx.beginPath();
  ctx.arc(0, 0, PORTAL_RADIUS + 26, 0, TAU);
  ctx.fill();

  for (let i = 0; i < 4; i++) {
    const r = 34 + i * 22;
    const spin = t * (active ? 0.8 : 0.16) * (i % 2 === 0 ? 1 : -1) + i;
    ctx.strokeStyle = withAlpha(color, active ? 0.5 - i * 0.09 : 0.18);
    ctx.lineWidth = (i === 0 ? 3 : 1.6) / world.zoom;
    ctx.setLineDash(i === 2 ? [10, 14] : []);
    ctx.beginPath();
    ctx.arc(0, 0, r + Math.sin(t * 1.6 + i) * 2.5, spin, spin + TAU * (0.55 + i * 0.08));
    ctx.stroke();
  }
  ctx.setLineDash([]);

  if (active) {
    ctx.globalCompositeOperation = 'lighter';
    const beam = ctx.createLinearGradient(0, -280, 0, 10);
    beam.addColorStop(0, 'rgba(192, 139, 255, 0)');
    beam.addColorStop(0.65, 'rgba(192, 139, 255, 0.1)');
    beam.addColorStop(1, 'rgba(192, 139, 255, 0.3)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(-12, -280);
    ctx.lineTo(12, -280);
    ctx.lineTo(PORTAL_RADIUS, 0);
    ctx.lineTo(-PORTAL_RADIUS, 0);
    ctx.closePath();
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    const glow = 6 + Math.sin(t * 4) * 1.8;
    ctx.fillStyle = 'rgba(236, 224, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(0, 0, glow, 0, TAU);
    ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(160, 150, 190, 0.55)';
    ctx.lineWidth = 2 / world.zoom;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(9, 0);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawTelegraphs(world: GameWorld) {
  const ctx = world.ctx;
  for (const telegraph of world.telegraphs) {
    const color = ENEMY_DEFS[telegraph.kind].color;
    const progress = 1 - telegraph.timer / telegraph.duration;
    const pulse = 0.65 + Math.sin(world.ambientTime * 22) * 0.25;
    ctx.save();
    ctx.translate(telegraph.x, telegraph.y);
    ctx.globalAlpha = 0.45 + progress * 0.5;
    ctx.strokeStyle = withAlpha(color, 0.9);
    ctx.lineWidth = 2 / world.zoom;
    ctx.beginPath();
    ctx.arc(0, 0, 34 - progress * 15, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = withAlpha(color, 0.55);
    ctx.beginPath();
    ctx.arc(0, 0, 42, -Math.PI / 2, -Math.PI / 2 + TAU * progress);
    ctx.stroke();
    ctx.globalAlpha = 0.1 * pulse;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, 32, 0, TAU);
    ctx.fill();
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = withAlpha(color, 0.8);
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const angle = (i * TAU) / 4 + world.ambientTime * 1.5;
      ctx.moveTo(Math.cos(angle) * 8, Math.sin(angle) * 8);
      ctx.lineTo(Math.cos(angle) * 18, Math.sin(angle) * 18);
    }
    ctx.stroke();
    ctx.restore();
  }
}

export function drawPickups(world: GameWorld) {
  const ctx = world.ctx;
  for (const pickup of world.pickups) {
    if (!isCurrentOrAdjacent(world.roomIndex, roomAtPoint(pickup.x, pickup.y))) {
      continue;
    }
    const color = pickupColor(pickup);
    const flying = pickup.kind === 'gold' && pickup.age >= GOLD_DROP.delay;
    const bob = flying ? 0 : Math.sin(pickup.age * 3.2) * 4;
    const pulse = 0.7 + Math.sin(pickup.age * 5) * 0.2;
    ctx.save();
    ctx.translate(pickup.x, pickup.y + bob);
    if (flying) drawGoldTrail(world, pickup, color);
    ctx.strokeStyle = withAlpha(color, 0.38);
    ctx.lineWidth = 2 / world.zoom;
    ctx.beginPath();
    ctx.arc(0, 0, 25 * pulse, 0, TAU);
    ctx.stroke();
    if (pickup.kind === 'weapon') drawWeaponPickup(world, pickup, color);
    else if (pickup.kind === 'gold') drawGoldPickup(world, pickup, color);
    else drawMedkitPickup(world, color);
    ctx.restore();
  }
}

/** Medkit icon, centred on the current origin. */
export function drawMedkitIcon(world: GameWorld, color: string) {
  const ctx = world.ctx;
  ctx.fillStyle = 'rgba(8, 24, 18, 0.95)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5 / world.zoom;
  ctx.beginPath();
  ctx.roundRect(-12, -12, 24, 24, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillRect(-2.5, -8, 5, 16);
  ctx.fillRect(-8, -2.5, 16, 5);
}

/** Short fading streak behind a coin that is flying into the player. */
function drawGoldTrail(world: GameWorld, pickup: Pickup, color: string) {
  const ctx = world.ctx;
  const angle = Math.atan2(
    world.player.y - pickup.y,
    world.player.x - pickup.x,
  );
  const backX = -Math.cos(angle);
  const backY = -Math.sin(angle);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = withAlpha(color, 0.45);
  ctx.lineWidth = 3.2 / world.zoom;
  ctx.beginPath();
  ctx.moveTo(backX * 8, backY * 8);
  ctx.lineTo(backX * 27, backY * 27);
  ctx.stroke();
  ctx.strokeStyle = withAlpha(color, 0.18);
  ctx.beginPath();
  ctx.moveTo(backX * 27, backY * 27);
  ctx.lineTo(backX * 42, backY * 42);
  ctx.stroke();
  ctx.restore();
}

/** Coins: a tilted disc with a ¥ mark and the amount under it. */
function drawGoldPickup(world: GameWorld, pickup: Pickup, color: string) {
  const ctx = world.ctx;
  ctx.rotate(Math.sin(pickup.age * 2.4) * 0.14);
  ctx.fillStyle = 'rgba(40, 28, 6, 0.95)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5 / world.zoom;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, TAU);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = withAlpha(color, 0.45);
  ctx.lineWidth = 1.4 / world.zoom;
  ctx.beginPath();
  ctx.arc(0, 0, 8.6, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2 / world.zoom;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, -5.5);
  ctx.lineTo(0, -0.8);
  ctx.lineTo(4, -5.5);
  ctx.moveTo(0, -0.8);
  ctx.lineTo(0, 6);
  ctx.moveTo(-3.6, 1.8);
  ctx.lineTo(3.6, 1.8);
  ctx.stroke();
  ctx.rotate(-Math.sin(pickup.age * 2.4) * 0.14);
  drawPickupLabel(world, `+${pickup.amount ?? 0}`, color);
}

/**
 * Gun icon, centred on the current origin. The shop and the dropped reward
 * share the same hexagon so a gun reads the same wherever it appears.
 */
export function drawWeaponIcon(world: GameWorld, color: string) {
  const ctx = world.ctx;
  ctx.fillStyle = 'rgba(8, 16, 24, 0.95)';
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5 / world.zoom;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = -Math.PI / 2 + (TAU * i) / 6;
    const x = Math.cos(angle) * 15;
    const y = Math.sin(angle) * 15;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Minimal gun glyph: barrel, stock and grip.
  ctx.fillStyle = color;
  ctx.fillRect(-8, -3.2, 13, 4);
  ctx.fillRect(-8, -3.2, 4.4, 7.4);
  ctx.fillRect(1.6, 0.8, 4, 6.4);
}

function drawWeaponPickup(world: GameWorld, pickup: Pickup, color: string) {
  if (!pickup.weapon) return;
  drawWeaponIcon(world, color);
  drawPickupLabel(world, WEAPONS[pickup.weapon].tag, color);
}

function drawMedkitPickup(world: GameWorld, color: string) {
  drawMedkitIcon(world, color);
}

function drawPickupLabel(world: GameWorld, text: string, color: string) {
  const ctx = world.ctx;
  ctx.fillStyle = withAlpha(color, 0.9);
  ctx.font = '700 9px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(text, 0, 31);
}
