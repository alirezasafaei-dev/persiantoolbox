/** Keep the permission decision of the Clipboard API. Older browsers can use a selection. */
export async function writeClipboardText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const active = document.activeElement;
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.dir = 'auto';
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.appendChild(field);
  try {
    field.select();
    if (!document.execCommand('copy')) {
      throw new Error('Copy was rejected');
    }
  } finally {
    field.remove();
    if (active instanceof HTMLElement) {
      active.focus({ preventScroll: true });
    }
  }
}
