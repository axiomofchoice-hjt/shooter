/** Bullets, missiles and shockwaves. */

import { armorOf } from '../armors';
import type { Bullet } from '../core/entities';
import { TAU, clamp, withAlpha } from '../core/math';
import type { GameWorld } from '../core/world';
import { MODULES } from '../modules';

export function drawBullets(world: GameWorld) {
  const ctx = world.ctx;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const bullet of world.bullets) {
    if (bullet.dart) {
      drawDart(world, bullet);
      continue;
    }
    if (bullet.missile || bullet.recycle) {
      drawMissile(world, bullet);
      continue;
    }
    if (bullet.shock) {
      drawShockShot(world, bullet);
      continue;
    }
    if (bullet.bubble) {
      drawBubble(world, bullet);
      continue;
    }
    const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
    if (bullet.squareBullet) {
      drawSquareBullet(world, bullet, speed);
    } else if (bullet.longBullet) {
      drawLongBullet(world, bullet, speed);
    } else {
      const baseTail = bullet.split
        ? 42
        : bullet.pierce > 0 || bullet.hitIds.length > 0
          ? 62
          : 27;
      // Clip the streak to the distance flown since the muzzle: a fresh shot
      // must never paint a tail reaching back behind its shooter. This showed
      // up as a pink rail streak poking out from behind the off-hand drone.
      const tailLength = Math.min(baseTail, bullet.traveled ?? baseTail);
      const tailX = bullet.x - (bullet.vx / speed) * tailLength;
      const tailY = bullet.y - (bullet.vy / speed) * tailLength;
      ctx.strokeStyle = withAlpha(bullet.color, 0.22);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(bullet.x, bullet.y);
      ctx.stroke();
      ctx.strokeStyle = withAlpha(bullet.color, 0.9);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(bullet.x, bullet.y);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(bullet.x, bullet.y, bullet.split ? 4.6 : 2.8, 0, TAU);
      ctx.fill();
    }
    if (bullet.critPierce) {
      // Crit-pierce rounds wear the module's ring so a passing shot is
      // readable as an endless piercing bullet, not a stray tracer.
      ctx.strokeStyle = withAlpha(MODULES.pierce.color, 0.75);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(bullet.x, bullet.y, bullet.radius + 3.4, 0, TAU);
      ctx.stroke();
    }
    if (bullet.split) {
      ctx.strokeStyle = withAlpha(bullet.color, 0.75);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(bullet.x, bullet.y, bullet.radius + 3, 0, TAU);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Pulse rounds: a bright bar stretched along the flight direction instead of
 * the usual round head. The tail is clipped by `traveled` for the same reason
 * as the regular streak, so a freshly fired bar never reaches behind the gun.
 */
function drawLongBullet(world: GameWorld, bullet: Bullet, speed: number) {
  const ctx = world.ctx;
  const dx = bullet.vx / speed;
  const dy = bullet.vy / speed;
  const halfLength = 16;
  const back = Math.min(halfLength, bullet.traveled ?? halfLength);
  const backX = bullet.x - dx * back;
  const backY = bullet.y - dy * back;
  const frontX = bullet.x + dx * halfLength;
  const frontY = bullet.y + dy * halfLength;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = withAlpha(bullet.color, 0.22);
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(backX, backY);
  ctx.lineTo(frontX, frontY);
  ctx.stroke();
  ctx.strokeStyle = withAlpha(bullet.color, 0.95);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(backX, backY);
  ctx.lineTo(frontX, frontY);
  ctx.stroke();
  ctx.strokeStyle = withAlpha('#ffffff', 0.9);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(backX, backY);
  ctx.lineTo(frontX, frontY);
  ctx.stroke();
  ctx.restore();
}

/**
 * Cube rounds: a square head turned with the flight direction, with a short
 * blocky streak behind it. The square silhouette is what separates these
 * shots from every round-headed gun at a glance.
 */
function drawSquareBullet(world: GameWorld, bullet: Bullet, speed: number) {
  const ctx = world.ctx;
  const dx = bullet.vx / speed;
  const dy = bullet.vy / speed;
  const tailLength = Math.min(30, bullet.traveled ?? 30);
  const tailX = bullet.x - dx * tailLength;
  const tailY = bullet.y - dy * tailLength;

  ctx.save();
  ctx.strokeStyle = withAlpha(bullet.color, 0.2);
  ctx.lineWidth = bullet.radius * 1.8;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(tailX, tailY);
  ctx.lineTo(bullet.x, bullet.y);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(bullet.x, bullet.y);
  ctx.rotate(Math.atan2(dy, dx));
  const half = bullet.radius;
  ctx.fillStyle = withAlpha(bullet.color, 0.34);
  ctx.fillRect(-half * 1.45, -half * 1.45, half * 2.9, half * 2.9);
  ctx.fillStyle = bullet.color;
  ctx.fillRect(-half, -half, half * 2, half * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.lineWidth = 1.35;
  ctx.strokeRect(-half * 0.72, -half * 0.72, half * 1.44, half * 1.44);
  ctx.restore();
}

/**
 * Grinding dart: a four-blade shuriken inside its cutting ring. A free dart
 * spins fast and draws a long streak; a cutting dart turns slowly and its
 * ring glows; an embedded dart sits on the wall with a pulse.
 */
function drawDart(world: GameWorld, bullet: Bullet) {
  const dart = bullet.dart;
  if (!dart) return;
  const ctx = world.ctx;
  const speed = Math.hypot(bullet.vx, bullet.vy);
  const angle = speed > 1 ? Math.atan2(bullet.vy, bullet.vx) : 0;
  const fade = clamp(bullet.life / 0.3, 0, 1);
  const hot = dart.cutting;

  if (speed > 120) {
    const streak = 18 + Math.min(1, speed / 1400) * 66;
    const tailX = bullet.x - Math.cos(angle) * streak;
    const tailY = bullet.y - Math.sin(angle) * streak;
    const grad = ctx.createLinearGradient(tailX, tailY, bullet.x, bullet.y);
    grad.addColorStop(0, withAlpha(bullet.color, 0));
    grad.addColorStop(1, withAlpha(bullet.color, 0.5 * fade));
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(bullet.x, bullet.y);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(bullet.x, bullet.y);

  // Cutting area: a faint disc with a dashed ring, brighter while grinding.
  const pulse = hot ? 0.5 + Math.sin(world.ambientTime * 18) * 0.5 : 0;
  ctx.strokeStyle = withAlpha(bullet.color, (hot ? 0.5 : 0.24) + pulse * 0.2);
  ctx.lineWidth = 1.2;
  ctx.setLineDash([6, 7]);
  ctx.lineDashOffset = -world.ambientTime * (hot ? 40 : 14);
  ctx.beginPath();
  ctx.arc(0, 0, dart.bladeRadius, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = withAlpha(bullet.color, 0.05 + (hot ? 0.05 : 0));
  ctx.beginPath();
  ctx.arc(0, 0, dart.bladeRadius, 0, TAU);
  ctx.fill();

  // Four-blade shuriken.
  ctx.rotate(dart.spin);
  const blade = dart.bladeRadius * 0.72;
  ctx.fillStyle = hot ? '#ffffff' : bullet.color;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    const next = a + TAU / 8;
    ctx.lineTo(Math.cos(a) * blade, Math.sin(a) * blade);
    ctx.lineTo(Math.cos(next) * blade * 0.34, Math.sin(next) * blade * 0.34);
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = withAlpha(bullet.color, 0.9);
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Hub.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 2.6, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Soap bubble: translucent film, bright rim and a faint motion streak. */
function drawBubble(world: GameWorld, bullet: Bullet) {
  const film = bullet.bubble;
  if (!film) return;
  const ctx = world.ctx;
  const fade = clamp(bullet.life / 0.7, 0, 1);
  const speed = Math.hypot(bullet.vx, bullet.vy);
  const wobble = 1 + Math.sin(world.ambientTime * 4.5 + film.seed) * 0.08;
  const radius = bullet.radius * wobble;

  if (speed > 80) {
    const dirX = bullet.vx / speed;
    const dirY = bullet.vy / speed;
    const tail = 10 + Math.min(24, speed * 0.03);
    ctx.strokeStyle = withAlpha(bullet.color, 0.2 * fade);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(bullet.x - dirX * tail, bullet.y - dirY * tail);
    ctx.lineTo(bullet.x, bullet.y);
    ctx.stroke();
  }

  ctx.fillStyle = withAlpha(bullet.color, 0.09 * fade);
  ctx.beginPath();
  ctx.arc(bullet.x, bullet.y, radius, 0, TAU);
  ctx.fill();

  // Soap-film rim: a thin white ring plus a colored lower edge.
  ctx.strokeStyle = withAlpha('#eafcff', 0.55 * fade);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(bullet.x, bullet.y, radius, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = withAlpha(bullet.color, 0.8 * fade);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(bullet.x, bullet.y, radius, -0.35, 1.35);
  ctx.stroke();

  // Specular dot offset from the centre, so it reads as a bubble not a dot.
  ctx.fillStyle = withAlpha('#ffffff', 0.8 * fade);
  ctx.beginPath();
  ctx.arc(
    bullet.x - radius * 0.34,
    bullet.y - radius * 0.34,
    radius * 0.2,
    0,
    TAU,
  );
  ctx.fill();
}

/** Lightning dart: fast trailing shard that hovers after its glide. */
export function drawStormDarts(world: GameWorld) {
  if (!world.stormDarts.length) return;
  const ctx = world.ctx;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const dart of world.stormDarts) {
    const fade =
      dart.age > dart.life - 0.25
        ? clamp((dart.life - dart.age) / 0.25, 0, 1)
        : 1;

    // Static AOE range indicator; the zap itself is only the arcs/sparks.
    ctx.strokeStyle = withAlpha(dart.color, 0.3 * fade);
    ctx.lineWidth = 1.4 / world.zoom;
    ctx.setLineDash([9, 12]);
    ctx.beginPath();
    ctx.arc(dart.x, dart.y, dart.aoeRadius, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = withAlpha(dart.color, 0.025 * fade);
    ctx.fill();

    const speed =
      dart.age < dart.fastTime
        ? dart.startSpeed +
          ((dart.glideSpeed - dart.startSpeed) * dart.age) / dart.fastTime
        : dart.glideSpeed;
    const trailLength = 16 + Math.min(1, speed / 600) * 58;
    const tailX = dart.x - dart.dirX * trailLength;
    const tailY = dart.y - dart.dirY * trailLength;
    const trail = ctx.createLinearGradient(tailX, tailY, dart.x, dart.y);
    trail.addColorStop(0, withAlpha(dart.color, 0));
    trail.addColorStop(1, withAlpha(dart.color, 0.42 * fade));
    ctx.strokeStyle = trail;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(dart.x, dart.y);
    ctx.stroke();

    const charge = clamp(
      (dart.age % dart.pulseInterval) / dart.pulseInterval,
      0,
      1,
    );
    ctx.save();
    ctx.translate(dart.x, dart.y);
    ctx.strokeStyle = withAlpha(dart.color, (0.22 + charge * 0.45) * fade);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 13 + charge * 5, 0, TAU);
    ctx.stroke();
    ctx.rotate(dart.age * 8 + dart.seed);
    ctx.fillStyle = withAlpha(dart.color, 0.32 * fade);
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, TAU);
    ctx.fill();
    ctx.fillStyle = withAlpha(dart.color, 0.95 * fade);
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(0, 3.2);
    ctx.lineTo(-9, 0);
    ctx.lineTo(0, -3.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = `rgba(255, 255, 255, ${0.9 * fade})`;
    ctx.beginPath();
    ctx.arc(0, 0, 2.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** Concussion shell: a glowing orb with a spinning containment ring. */
function drawShockShot(world: GameWorld, bullet: Bullet) {
  const ctx = world.ctx;
  const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
  const dirX = bullet.vx / speed;
  const dirY = bullet.vy / speed;
  const pulse = 1 + Math.sin(world.ambientTime * 20 + bullet.x * 0.02) * 0.12;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = withAlpha(bullet.color, 0.28);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(bullet.x - dirX * 26, bullet.y - dirY * 26);
  ctx.lineTo(bullet.x, bullet.y);
  ctx.stroke();
  ctx.translate(bullet.x, bullet.y);
  ctx.fillStyle = withAlpha(bullet.color, 0.18);
  ctx.beginPath();
  ctx.arc(0, 0, 18 * pulse, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = withAlpha(bullet.color, 0.55);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, 11 * pulse, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = bullet.color;
  ctx.beginPath();
  ctx.arc(0, 0, bullet.radius, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-1.5, -1.5, 3, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Expanding rings left by a concussion shell. */
export function drawShockwaves(world: GameWorld) {
  if (!world.shockwaves.length) return;
  const ctx = world.ctx;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const wave of world.shockwaves) {
    const t = clamp(1 - wave.life / wave.maxLife, 0, 1);
    const radius = wave.maxRadius * (1 - Math.pow(1 - t, 2));
    const fade = 1 - t;
    const glow = ctx.createRadialGradient(
      wave.x,
      wave.y,
      0,
      wave.x,
      wave.y,
      Math.max(1, radius),
    );
    glow.addColorStop(0, withAlpha(wave.color, 0.22 * fade));
    glow.addColorStop(0.6, withAlpha(wave.color, 0.1 * fade));
    glow.addColorStop(1, withAlpha(wave.color, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, radius, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = withAlpha(wave.color, 0.95 * fade);
    ctx.lineWidth = 11 * fade + 2;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, radius, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.8 * fade})`;
    ctx.lineWidth = 2.5 * fade + 1;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, radius * 0.82, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = withAlpha(wave.color, 0.5 * fade);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, radius * 0.55, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}

/** Seeker missile: curved trail plus a small arrowhead pointing where it flies. */
function drawMissile(world: GameWorld, bullet: Bullet) {
  const ctx = world.ctx;
  const trail = bullet.trail ?? [];
  if (trail.length > 1) {
    ctx.strokeStyle = withAlpha(bullet.color, 0.16);
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
    ctx.lineTo(bullet.x, bullet.y);
    ctx.stroke();
    ctx.strokeStyle = withAlpha(bullet.color, 0.55);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);
    for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
    ctx.lineTo(bullet.x, bullet.y);
    ctx.stroke();
  }
  const angle = Math.atan2(bullet.vy, bullet.vx);
  ctx.save();
  ctx.translate(bullet.x, bullet.y);
  if (bullet.recycle) {
    // Spinning salvage halo, so the bolt reads differently from the seeker.
    ctx.save();
    ctx.rotate(world.ambientTime * 3.2);
    ctx.strokeStyle = withAlpha(bullet.color, 0.8);
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, TAU * 0.72);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
  ctx.rotate(angle);
  ctx.fillStyle = withAlpha(bullet.color, 0.35);
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, TAU);
  ctx.fill();
  ctx.fillStyle = bullet.color;
  ctx.beginPath();
  ctx.moveTo(9, 0);
  ctx.lineTo(-4, 4.5);
  ctx.lineTo(-2, 0);
  ctx.lineTo(-4, -4.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(1, 0, 2.2, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/**
 * Ring that marks a hostile shot crawling through the slow field. Anything
 * inside the aura gets it, so the player can see which shots just got slowed
 * and which are still coming in at full speed.
 */
function drawSlowFieldRing(world: GameWorld, x: number, y: number, radius: number) {
  const player = world.player;
  const armor = armorOf(player.armor);
  const field = armor.field;
  if (!field || player.dead) return;
  const dx = x - player.x;
  const dy = y - player.y;
  if (dx * dx + dy * dy > field.radius * field.radius) return;
  const ctx = world.ctx;
  ctx.save();
  ctx.strokeStyle = withAlpha(armor.color, 0.55);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(x, y, radius + 4, 0, TAU);
  ctx.stroke();
  ctx.restore();
}

export function drawEnemyBullets(world: GameWorld) {
  const ctx = world.ctx;
  for (const bullet of world.enemyBullets) {
    const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
    ctx.save();
    ctx.strokeStyle = withAlpha(bullet.color, 0.35);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(
      bullet.x - (bullet.vx / speed) * 22,
      bullet.y - (bullet.vy / speed) * 22,
    );
    ctx.lineTo(bullet.x, bullet.y);
    ctx.stroke();
    ctx.fillStyle = bullet.color;
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, bullet.radius * 0.45, 0, TAU);
    ctx.fill();
    // Ricochet shots keep a thin ring so the bounces are readable in flight.
    if (bullet.bouncesLeft) {
      ctx.strokeStyle = withAlpha(bullet.color, 0.6);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bullet.x, bullet.y, bullet.radius + 3.2, 0, TAU);
      ctx.stroke();
    }
    // The scorcher bolt is a seed, not a plain shot: dashed halo, no bounce.
    if (bullet.scorch) {
      ctx.strokeStyle = withAlpha('#ffcf6b', 0.6);
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(bullet.x, bullet.y, bullet.radius + 4.5, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
    drawSlowFieldRing(world, bullet.x, bullet.y, bullet.radius);
  }
}

/** Hostile laser lines: a hot core and a wide glow, with no projectile caps. */
export function drawEnemyLasers(world: GameWorld) {
  if (!world.enemyLasers?.length) return;
  const ctx = world.ctx;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (const beam of world.enemyLasers) {
    const alpha = Math.pow(clamp(beam.life / beam.maxLife, 0, 1), 0.55);
    const flicker = 0.86 + Math.sin(world.ambientTime * 90 + beam.seed) * 0.14;
    const strokes: Array<[number, string]> = [
      [beam.width * 6, withAlpha(beam.color, 0.09 * alpha * flicker)],
      [beam.width * 2.2, withAlpha(beam.color, 0.32 * alpha * flicker)],
      [beam.width, withAlpha(beam.color, 0.9 * alpha)],
      [Math.max(1, beam.width * 0.42), `rgba(255, 246, 232, ${0.95 * alpha})`],
    ];
    for (const [lineWidth, strokeStyle] of strokes) {
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      ctx.moveTo(beam.x1, beam.y1);
      ctx.lineTo(beam.x2, beam.y2);
      ctx.stroke();
    }

    // A cross burn where the beam meets the wall, so the end reads as an
    // impact rather than as a round projectile.
    ctx.strokeStyle = withAlpha('#fff1e0', 0.75 * alpha);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(beam.x2 - 9, beam.y2 - 9);
    ctx.lineTo(beam.x2 + 9, beam.y2 + 9);
    ctx.moveTo(beam.x2 - 9, beam.y2 + 9);
    ctx.lineTo(beam.x2 + 9, beam.y2 - 9);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawShells(world: GameWorld) {
  const ctx = world.ctx;
  if (!world.shells.length) return;
  for (const shell of world.shells) {
    drawSlowFieldRing(world, shell.x, shell.y, shell.radius + 2);
    // Target reticle stays at the aim point, so moving away visibly dodges it.
    const t = clamp(shell.traveled / Math.max(1, shell.total), 0, 1);
    ctx.save();
    ctx.globalAlpha = 0.2 + t * 0.55;
    ctx.strokeStyle = withAlpha(shell.color, 0.75);
    ctx.lineWidth = 1.3;
    ctx.setLineDash([5, 6]);
    ctx.beginPath();
    ctx.arc(shell.targetX, shell.targetY, 17 + Math.sin(world.elapsed * 7) * 2, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(shell.targetX - 24, shell.targetY);
    ctx.lineTo(shell.targetX - 12, shell.targetY);
    ctx.moveTo(shell.targetX + 12, shell.targetY);
    ctx.lineTo(shell.targetX + 24, shell.targetY);
    ctx.moveTo(shell.targetX, shell.targetY - 24);
    ctx.lineTo(shell.targetX, shell.targetY - 12);
    ctx.moveTo(shell.targetX, shell.targetY + 12);
    ctx.lineTo(shell.targetX, shell.targetY + 24);
    ctx.stroke();
    ctx.restore();

    const speed = Math.hypot(shell.vx, shell.vy) || 1;
    ctx.save();
    ctx.translate(shell.x, shell.y);

    // Comet tail.
    ctx.strokeStyle = withAlpha(shell.color, 0.4);
    ctx.lineWidth = shell.radius * 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-(shell.vx / speed) * 26, -(shell.vy / speed) * 26);
    ctx.lineTo(0, 0);
    ctx.stroke();

    // Glow.
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, shell.radius * 3.2);
    glow.addColorStop(0, withAlpha(shell.color, 0.5));
    glow.addColorStop(1, withAlpha(shell.color, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, shell.radius * 3.2, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    ctx.rotate(shell.spin);
    ctx.fillStyle = 'rgba(34, 14, 4, 0.92)';
    ctx.strokeStyle = shell.color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, shell.radius, 0, TAU);
    ctx.fill();
    ctx.stroke();

    // Orbiting arc that hints at the ring it will burst into.
    ctx.strokeStyle = withAlpha('#ffffff', 0.55);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, shell.radius + 6, 0, TAU * 0.62);
    ctx.stroke();

    ctx.fillStyle = '#fff1e0';
    ctx.beginPath();
    ctx.arc(0, 0, shell.radius * 0.45, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

export function drawHomings(world: GameWorld) {
  const ctx = world.ctx;
  if (!world.homings.length) return;
  for (const missile of world.homings) {
    const seeking = missile.seek > 0;
    // Locked missiles keep their hot colour; without a lock they go grey,
    // which is the cue that the next move just has to be a sidestep.
    const color = seeking ? missile.color : '#c1b2bd';

    // Curved smoke trail. Dashed while seeking, straight once the lock drops,
    // which is the main read for "it stopped following me".
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 1; i < missile.trail.length; i++) {
      const a = missile.trail[i - 1];
      const b = missile.trail[i];
      const t = i / Math.max(1, missile.trail.length - 1);
      ctx.strokeStyle = withAlpha(color, t * (seeking ? 0.42 : 0.24));
      ctx.lineWidth = 1 + t * 5.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    const glow = ctx.createRadialGradient(
      missile.x,
      missile.y,
      1,
      missile.x,
      missile.y,
      missile.radius * 3.4,
    );
    glow.addColorStop(0, withAlpha(color, seeking ? 0.55 : 0.3));
    glow.addColorStop(1, withAlpha(color, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(missile.x, missile.y, missile.radius * 3.4, 0, TAU);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(missile.x, missile.y);
    ctx.rotate(missile.angle);
    ctx.beginPath();
    ctx.moveTo(missile.radius * 2, 0);
    ctx.lineTo(-missile.radius * 1.1, missile.radius * 0.9);
    ctx.lineTo(-missile.radius * 0.45, 0);
    ctx.lineTo(-missile.radius * 1.1, -missile.radius * 0.9);
    ctx.closePath();
    ctx.fillStyle = withAlpha(color, 0.82);
    ctx.fill();
    ctx.strokeStyle = seeking ? '#ffffff' : withAlpha(color, 0.5);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = seeking ? '#ffffff' : '#f2e9f7';
    ctx.beginPath();
    ctx.arc(0, 0, missile.radius * 0.38, 0, TAU);
    ctx.fill();
    ctx.restore();

    drawSlowFieldRing(world, missile.x, missile.y, missile.radius + 2);

    if (seeking) {
      // Dashed seeker ring spins only while the missile still has a lock.
      ctx.save();
      ctx.translate(missile.x, missile.y);
      ctx.strokeStyle = withAlpha('#ffffff', 0.6);
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, missile.radius + 6, missile.spin, missile.spin + TAU * 0.7);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }
}

export function drawBlasts(world: GameWorld) {
  if (!world.blasts.length) return;
  const ctx = world.ctx;
  for (const blast of world.blasts) {
    const t = 1 - blast.life / blast.maxLife;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = withAlpha(blast.color, (1 - t) * 0.9);
    ctx.lineWidth = 3.6 * (1 - t) + 0.6;
    ctx.beginPath();
    ctx.arc(blast.x, blast.y, blast.radius * (0.35 + t * 0.9), 0, TAU);
    ctx.stroke();
    ctx.fillStyle = withAlpha('#ffffff', (1 - t) * 0.18);
    ctx.beginPath();
    ctx.arc(blast.x, blast.y, blast.radius * (0.85 - t * 0.7), 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}
