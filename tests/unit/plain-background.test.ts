import { describe, expect, it, vi } from 'vitest';
import { clearPlainBackground } from '@/features/image-tools/utils/plain-background';

function fixture(width: number, height: number, fill: number[]) {
  const data = new Uint8ClampedArray(width * height * 4);
  const set = (x: number, y: number, rgba: number[]) => data.set(rgba, 4 * (x + y * width));
  const get = (x: number, y: number) =>
    Array.from(data.slice(4 * (x + y * width), 4 * (x + y * width) + 4));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) set(x, y, fill);
  return { width, height, data, set, get };
}
const ink = [15, 33, 65, 255],
  paper = [230, 234, 232, 255],
  clear = [0, 0, 0, 0];
describe('local removal of connected plain backgrounds', () => {
  it.each([
    [paper, ink],
    [ink, paper],
  ])('only clears connected exterior pixels on %j', async (background, subject) => {
    const photo = fixture(20, 18, background);
    for (let y = 4; y < 14; y++) for (let x = 4; x < 16; x++) photo.set(x, y, subject);
    for (let y = 6; y < 12; y++) for (let x = 6; x < 14; x++) photo.set(x, y, background);
    photo.set(4, 4, [...subject.slice(0, 3), 133]);
    photo.set(5, 5, background);
    photo.set(15, 13, background);
    photo.set(14, 12, background);
    photo.set(0, 1, [Number(background[0]) + 6, ...background.slice(1)]);
    await clearPlainBackground(photo, new AbortController().signal);
    for (const [x, y] of [
      [0, 0],
      [0, 1],
      [19, 17],
      [2, 11],
      [15, 13],
    ] as const)
      expect(photo.get(x, y)).toEqual(clear);
    for (const [x, y] of [
      [7, 6],
      [12, 11],
      [5, 5],
      [14, 12],
    ] as const)
      expect(photo.get(x, y)).toEqual(background);
    expect(photo.get(4, 4)).toEqual([...subject.slice(0, 3), 133]);
    expect(photo.get(13, 13)).toEqual(subject);
  });
  it('rejects flat, inconsistent and transparent borders', async () => {
    const signal = new AbortController().signal;
    await expect(clearPlainBackground(fixture(18, 19, paper), signal)).rejects.toThrow(/سوژه/);
    await expect(clearPlainBackground(fixture(18, 19, clear), signal)).rejects.toThrow(
      /پس‌زمینه|لبه/,
    );
    const noisy = fixture(18, 19, paper);
    for (let x = 0; x < 18; x++) noisy.set(x, 0, ink);
    await expect(clearPlainBackground(noisy, signal)).rejects.toThrow(/یک‌دست|یکدست/);
  });
  it('rejects invalid storage and oversized images without allocating a queue', async () => {
    const data = new Uint8ClampedArray(16);
    const signal = new AbortController().signal;
    for (const [width, height] of [
      [1, 1],
      [4, 4],
      [Number.NaN, 3],
      [2.5, 8],
      [10000, 3000],
    ] as const) {
      await expect(clearPlainBackground({ width, height, data }, signal)).rejects.toBeInstanceOf(
        RangeError,
      );
    }
  });
  it('yields and cancels while running without reporting success', async () => {
    const controller = new AbortController();
    const photo = fixture(520, 510, paper);
    photo.set(245, 245, ink);
    const stop = vi.fn(() => controller.abort());
    const timer = setTimeout(stop, 0);
    try {
      await expect(clearPlainBackground(photo, controller.signal)).rejects.toMatchObject({
        name: 'AbortError',
      });
      expect(stop).toHaveBeenCalledOnce();
      const untouched = fixture(8, 8, ink);
      await expect(clearPlainBackground(untouched, controller.signal)).rejects.toMatchObject({
        name: 'AbortError',
      });
      expect(untouched.get(0, 0)).toEqual(ink);
    } finally {
      clearTimeout(timer);
    }
  });
});
