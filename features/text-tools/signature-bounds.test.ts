import { describe, expect, it } from 'vitest';
import { inkBounds } from './signature-bounds';

function sheet(width: number, height: number, positions: [number, number, number][]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (const [x, y, a] of positions) {
    data[(y * width + x) * 4 + 3] = a;
  }
  return { data, width, height };
}

describe('signature crop', () => {
  it('does not make a download from a clear canvas', () => {
    expect(inkBounds(sheet(200, 40, []), 12)).toBeNull();
  });
  it('includes the faintest edge and the last pixel of a separate stroke', () => {
    expect(
      inkBounds(
        sheet(128, 70, [
          [22, 11, 255],
          [67, 29, 1],
          [76, 17, 100],
        ]),
        5,
      ),
    ).toEqual({ x: 17, y: 6, width: 65, height: 29 });
  });
  it('clips the margin to the original drawing area and preserves single taps', () => {
    expect(inkBounds(sheet(21, 11, [[20, 0, 255]]), 4)).toEqual({
      x: 16,
      y: 0,
      width: 5,
      height: 5,
    });
    expect(
      inkBounds(
        sheet(21, 11, [
          [0, 10, 255],
          [20, 0, 255],
        ]),
        18,
      ),
    ).toEqual({ x: 0, y: 0, width: 21, height: 11 });
  });
});
