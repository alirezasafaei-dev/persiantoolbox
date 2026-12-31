import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeClipboardText } from '@/shared/utils/clipboard';

const sample = 'آزمایش\\n\nدوم · می‌روم <b> & "کپی"';
const webKit = { vendor: 'Apple Computer, Inc.', platform: 'Win32' };
function setup(platform: { vendor: string; platform: string }, active = true) {
  const writeText = vi.fn().mockResolvedValue(undefined);
  const readText = vi.fn();
  const query = vi.fn().mockRejectedValue(new TypeError('unsupported permission name'));
  const button = document.createElement('button');
  document.body.appendChild(button);
  button.focus();
  let selected = '';
  const command = vi.fn((type: string) => {
    const el = document.activeElement;
    if (!(el instanceof HTMLTextAreaElement) || type !== 'copy') return false;
    selected = el.value.slice(el.selectionStart, el.selectionEnd);
    return el.readOnly;
  });
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('navigator', {
    ...platform,
    userActivation: { isActive: active },
    permissions: { query },
    clipboard: { writeText, readText },
  });
  Object.defineProperty(document, 'execCommand', { value: command, configurable: true });
  Object.defineProperty(document, 'queryCommandSupported', {
    value: (k: string) => k === 'copy',
    configurable: true,
  });
  return { writeText, readText, command, button, query, selected: () => selected };
}
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'execCommand');
  Reflect.deleteProperty(document, 'queryCommandSupported');
  document.body.replaceChildren();
});
describe('plain text clipboard delivery', () => {
  it('copies the current selection in Windows WebKit and restores focus without reading the clipboard', async () => {
    const c = setup(webKit);
    await writeClipboardText(sample);
    expect(c.command).toHaveBeenCalledExactlyOnceWith('copy');
    expect(c.selected()).toBe(sample);
    expect(c.button).toHaveFocus();
    expect(document.querySelector('textarea')).toBeNull();
    expect(c.writeText).not.toHaveBeenCalled();
    expect(c.readText).not.toHaveBeenCalled();
  });
  it('rejects a failed selection command without a second write or a leftover field', async () => {
    const c = setup(webKit);
    c.command.mockReturnValueOnce(false);
    await expect(writeClipboardText(sample)).rejects.toThrow();
    expect(c.command).toHaveBeenCalledTimes(1);
    expect(c.writeText).not.toHaveBeenCalled();
    expect(c.button).toHaveFocus();
    expect(document.querySelector('textarea')).toBeNull();
  });
  it.each(['inactive', 'denied', 'insecure', 'permission error', 'unsupported command'])(
    'refuses a Windows WebKit write when %s',
    async (reason) => {
      const c = setup(webKit, reason !== 'inactive');
      if (reason === 'insecure') vi.stubGlobal('isSecureContext', false);
      if (reason === 'denied') c.query.mockResolvedValueOnce({ state: 'denied' });
      if (reason === 'permission error')
        c.query.mockRejectedValueOnce(new DOMException('Denied', 'NotAllowedError'));
      if (reason === 'unsupported command')
        Object.defineProperty(document, 'queryCommandSupported', {
          value: () => false,
          configurable: true,
        });
      await expect(writeClipboardText(sample)).rejects.toThrow();
      expect(c.writeText).not.toHaveBeenCalled();
      expect(c.readText).not.toHaveBeenCalled();
      expect(c.command).not.toHaveBeenCalled();
    },
  );
  it.each([
    { ...webKit, platform: 'MacIntel' },
    { ...webKit, platform: 'iPhone' },
    { platform: 'Win32', vendor: 'Google Inc.' },
    { platform: 'Win32', vendor: '' },
  ])('keeps modern write and never retries an explicit denial for %o', async (platform) => {
    const c = setup(platform);
    await writeClipboardText(sample);
    expect(c.writeText).toHaveBeenCalledExactlyOnceWith(sample);
    const denial = new DOMException('Denied', 'NotAllowedError');
    c.writeText.mockRejectedValueOnce(denial);
    await expect(writeClipboardText(sample)).rejects.toBe(denial);
    expect(c.command).not.toHaveBeenCalled();
    expect(c.readText).not.toHaveBeenCalled();
    expect(c.query).not.toHaveBeenCalled();
  });
  it('retains the native selection path in older browsers with no clipboard API', async () => {
    const c = setup({ vendor: '', platform: 'other' });
    vi.stubGlobal('navigator', {});
    await writeClipboardText(sample);
    expect(c.selected()).toBe(sample);
    expect(c.button).toHaveFocus();
    expect(document.querySelector('textarea')).toBeNull();
  });
});
