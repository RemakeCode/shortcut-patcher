import type { CommunityFeedItem } from '@/shared/types';
import { getCardVariant } from '@/shared/utils/utils';

interface GridShape {
  w: number;
  h: number;
  label: string;
}

export interface PlacedGridItem {
  published_file_id?: string;
  gridType: string;
  gridRowStart: number;
  gridColStart: number;
  spanWidth: number;
  spanHeight: number;
  [key: string]: unknown;
}

/**
 * Processes items into chunks that don't have "bleeding"
 * items (items spanning across the cut point).
 */
export function getDynamicChunks(items: CommunityFeedItem[], numCols = 5): PlacedGridItem[][] {
  const { gridLayout, placedItems } = rowPacker(items, numCols);
  const chunks = [];
  let currentStartRow = 0;

  for (let r = 0; r < gridLayout.length; r++) {
    // Check if the current row is completely filled
    const isRowFull = !gridLayout[r].includes(null) && !gridLayout[r].includes('GAP');

    // Check if any items in this row extend into the next row (spanHeight > 1)
    const hasBleedingItems = placedItems.some(
      (item) => item.gridRowStart <= r && item.gridRowStart + item.spanHeight - 1 > r
    );

    // If row is full and no items bleed out, this is a clean break point
    if (isRowFull && !hasBleedingItems) {
      const chunkItems = placedItems.filter((item) => item.gridRowStart >= currentStartRow && item.gridRowStart <= r);

      chunks.push(chunkItems);
      currentStartRow = r + 1;
    }
  }
  return chunks;
}

function rowPacker(
  items: CommunityFeedItem[],
  numCols = 5
): { gridLayout: (string | null)[][]; placedItems: PlacedGridItem[] } {
  const grid: (string | null)[][] = [];
  const placedItems: PlacedGridItem[] = [];
  const queue = [...items];

  function getShape(item: CommunityFeedItem): GridShape {
    const variant = getCardVariant(item.type, item.imageWidth, item.imageHeight);
    if (variant === 'video') {
      return { w: 2, h: 1, label: 'Video' };
    }
    if (variant === 'tall-artwork') {
      return { w: 1, h: 2, label: 'Tall Artwork' };
    }
    return { w: 1, h: 1, label: 'Standard' };
  }

  function canFit(shape: GridShape, r: number, c: number): boolean {
    if (c + shape.w > numCols) return false;
    for (let i = 0; i < shape.h; i++) {
      for (let j = 0; j < shape.w; j++) {
        if (grid[r + i] && grid[r + i][c + j]) return false;
      }
    }
    return true;
  }

  function place(item: CommunityFeedItem, shape: GridShape, r: number, c: number): void {
    for (let i = 0; i < shape.h; i++) {
      if (!grid[r + i]) grid[r + i] = new Array<string | null>(numCols).fill(null);
      for (let j = 0; j < shape.w; j++) {
        grid[r + i][c + j] = `[${shape.label}] ${String(item.published_file_id ?? '')}`;
      }
    }

    placedItems.push({
      ...item,
      gridType: shape.label,
      gridRowStart: r,
      gridColStart: c,
      spanWidth: shape.w,
      spanHeight: shape.h
    } as PlacedGridItem);
  }

  let r = 0;

  // Keep looping until every item is placed
  while (queue.length > 0) {
    if (!grid[r]) grid[r] = new Array(numCols).fill(null);

    // Find the next empty column in the current row
    let c = 0;
    while (c < numCols && grid[r][c] !== null) {
      c++;
    }

    // Move to the next row if the current one is completely full
    if (c === numCols) {
      r++;
      continue;
    }

    // Look ahead in the queue to find the first item that fits the gap
    let placed = false;
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      const shape = getShape(item);

      if (canFit(shape, r, c)) {
        place(item, shape, r, c);
        queue.splice(i, 1); // Remove the placed item from the queue
        placed = true;
        break; // Stop looking ahead, move to the next empty cell
      }
    }

    // Fallback: If nothing fits the remaining space (e.g., 1 space left but only 2-col videos remain)
    // Mark it as a GAP to prevent infinite loops.
    if (!placed) {
      grid[r][c] = 'GAP';
    }
  }

  return {
    gridLayout: grid,
    placedItems: placedItems
  };
}
