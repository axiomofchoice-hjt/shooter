import { GRID_COLS, GRID_ROWS, MIN_COL, ROOMS } from '../game/core/dungeon';
import type { HudSnapshot } from '../game/types';

const CELL = 12;
const GAP = 1;
const PITCH = CELL + GAP;
const MAP_WIDTH = GRID_COLS * PITCH - GAP;
const MAP_HEIGHT = GRID_ROWS * PITCH - GAP;

/**
 * Top-right dungeon map: the 7 × 3 grid, the main line in the middle row and
 * the special rooms around it. Every cell is a single flat colour — nothing is
 * drawn in the gaps or inside a cell — so a room is read by its colour alone:
 * cleared is green, the portal is violet (brighter once active), special rooms
 * are amber, and the room the player is in is the one solid cyan block. It
 * shows only while no encounter is running.
 */
export function Minimap({ hud }: { hud: HudSnapshot }) {
  if (hud.mode !== 'dungeon') return null;

  return (
    <div
      className={`minimap ${hud.encounterActive ? 'is-hidden' : ''}`}
      aria-hidden="true"
    >
      <span className="minimap-label">MAP</span>
      <svg
        className="minimap-svg"
        viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
        width={MAP_WIDTH}
        height={MAP_HEIGHT}
        role="presentation"
      >
        {ROOMS.map((room) => {
          // One class per cell: a room never mixes two colours.
          let kind = '';
          if (room.id === hud.room) kind = ' is-current';
          else if (room.id === hud.shopRoom) kind = ' is-shop';
          else if (room.kind === 'portal') {
            kind = hud.portalActive ? ' is-portal is-lit' : ' is-portal';
          } else if (room.kind === 'special') kind = ' is-special';
          else if (room.kind === 'combat' && room.id <= hud.roomsCleared) {
            kind = ' is-cleared';
          }
          return (
            <rect
              key={room.id}
              className={`map-room${kind}`}
              x={(room.col - MIN_COL) * PITCH}
              y={room.row * PITCH}
              width={CELL}
              height={CELL}
              rx={1}
            />
          );
        })}
      </svg>
    </div>
  );
}
