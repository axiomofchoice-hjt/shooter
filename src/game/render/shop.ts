/** The floor shop: a sign and three pedestals in the chosen special room. */

import { SHOP } from '../core/config';
import { isCurrentOrAdjacent, roomRect } from '../core/dungeon';
import { TAU, dist, withAlpha } from '../core/math';
import type { GameWorld } from '../core/world';
import type { ShopItem } from '../core/entities';
import { WEAPONS } from '../weapons';
import { drawMedkitIcon, drawWeaponIcon } from './props';
import { glow } from './shared';

export function drawShop(world: GameWorld) {
  if (world.mode !== 'dungeon' || world.shopRoom === null) return;
  // The shop is part of the floor, not the current room: standing outside the
  // doorway still shows the sign and the pedestals. Only direct neighbours
  // count; a shop one room further away is not rendered. Buying is still
  // gated by the room in `tryBuyShopItem`.
  if (!isCurrentOrAdjacent(world.roomIndex, world.shopRoom)) return;
  const rect = roomRect(world.shopRoom);
  const cx = (rect.left + rect.right) / 2;
  const ctx = world.ctx;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = withAlpha('#ffd166', 0.92);
  ctx.fillText('SHOP · 商店', cx, rect.top + 214);
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = withAlpha('#ffd166', 0.5);
  ctx.fillText('靠近商品即可购买', cx, rect.top + 234);
  ctx.strokeStyle = withAlpha('#ffd166', 0.28);
  ctx.lineWidth = 1.2 / world.zoom;
  ctx.beginPath();
  ctx.moveTo(cx - 78, rect.top + 250);
  ctx.lineTo(cx - 14, rect.top + 250);
  ctx.moveTo(cx + 14, rect.top + 250);
  ctx.lineTo(cx + 78, rect.top + 250);
  ctx.stroke();
  ctx.restore();

  for (const item of world.shopStock) drawPedestal(world, item);
}

function drawPedestal(world: GameWorld, item: ShopItem) {
  const ctx = world.ctx;
  const t = world.ambientTime;
  const color =
    item.kind === 'weapon' && item.weapon
      ? WEAPONS[item.weapon].color
      : '#7dff9b';
  const near =
    dist(item.x, item.y, world.player.x, world.player.y) <=
    SHOP.radius + world.player.radius;
  const affordable = world.gold >= item.price;
  const bob = Math.sin(t * 2.6 + item.x * 0.013) * 3.5;
  const pulse = 0.55 + Math.sin(t * 4.2 + item.x * 0.02) * 0.2;

  ctx.save();
  ctx.translate(item.x, item.y);

  // Soft lamp over the pedestal, dimmed once the slot is empty.
  ctx.fillStyle = glow(world, color, item.sold ? 0.15 : 0.4, 44);
  ctx.beginPath();
  ctx.arc(0, -6, 44, 0, TAU);
  ctx.fill();

  // Floor plate and a dashed approach ring.
  ctx.fillStyle = 'rgba(8, 16, 24, 0.82)';
  ctx.strokeStyle = withAlpha(color, item.sold ? 0.2 : 0.5);
  ctx.lineWidth = 2 / world.zoom;
  ctx.beginPath();
  ctx.arc(0, 0, 43, 0, TAU);
  ctx.fill();
  ctx.stroke();

  if (!item.sold) {
    ctx.strokeStyle = withAlpha(
      near && affordable ? '#ffd166' : color,
      near && affordable ? 0.75 : 0.22,
    );
    ctx.lineWidth = 1.4 / world.zoom;
    ctx.setLineDash([6 / world.zoom, 7 / world.zoom]);
    ctx.beginPath();
    ctx.arc(0, 0, 49 + (near && affordable ? pulse * 2 : 0), 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.save();
    ctx.translate(0, -40 + bob);
    if (item.kind === 'weapon' && item.weapon) {
      drawWeaponIcon(world, color);
    } else {
      drawMedkitIcon(world, '#7dff9b');
    }
    ctx.restore();

    // Price and what the item does.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = affordable ? '#ffd166' : '#ff8a8a';
    ctx.fillText(`¥${item.price}`, 0, 40);
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = withAlpha('#d7f7ff', 0.72);
    ctx.fillText(
      item.kind === 'weapon' && item.weapon
        ? WEAPONS[item.weapon].name
        : `血包 +${SHOP.medkitHeal}`,
      0,
      57,
    );
  } else {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = 'rgba(154, 166, 178, 0.45)';
    ctx.fillText('SOLD', 0, 2);
  }
  ctx.restore();
}
