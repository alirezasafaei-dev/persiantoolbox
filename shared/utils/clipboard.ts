// The Windows WebKit port can resolve writeText without changing the OS clipboard.
// Use its native selection command only inside an active copy gesture. Never retry a rejection.
async function requireSelectionPermission() {
  if (
    !window.isSecureContext ||
    !navigator.userActivation?.isActive ||
    !document.queryCommandSupported?.('copy')
  ) {
    throw new Error('Copy requires a supported, user-initiated action');
  }
  try {
    const permission = await navigator.permissions?.query({
      name: 'clipboard-write' as PermissionName,
    });
    if (permission?.state === 'denied') {
      throw new DOMException('Copy denied', 'NotAllowedError');
    }
  } catch (error) {
    // WebKit does not recognize the clipboard-write permission descriptor.
    if (!(error instanceof TypeError)) {
      throw error;
    }
  }
}

export async function writeClipboardText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    if (navigator.vendor !== 'Apple Computer, Inc.' || navigator.platform !== 'Win32') {
      await navigator.clipboard.writeText(text);
      return;
    }
    await requireSelectionPermission();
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
    field.focus({ preventScroll: true });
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
