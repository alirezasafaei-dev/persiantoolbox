import { BadRequestError } from '@/lib/server/api-errors';

// Bound each part before checking the unquoted addresses used by our signup form.
function isNewsletterAddress(email: string) {
  if (email.length > 254) {
    return false;
  }
  const at = email.indexOf('@');
  if (at < 1 || at > 64 || at !== email.lastIndexOf('@')) {
    return false;
  }

  const local = email.slice(0, at);
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return false;
  }
  if (/[\p{C}\s()<>,:;"\\[\]]/u.test(local)) {
    return false;
  }

  const labels = email.slice(at + 1).split('.');
  return (
    labels.length > 1 &&
    labels.every(
      (label) =>
        label.length > 0 &&
        label.length <= 63 &&
        !label.startsWith('-') &&
        !label.endsWith('-') &&
        /^[\p{L}\p{M}\p{N}-]+$/u.test(label),
    )
  );
}

export async function readNewsletterAddress(request: Request): Promise<string> {
  const body: unknown = await request.json().catch(() => null);
  const raw = body && typeof body === 'object' && 'email' in body ? body.email : undefined;
  if (typeof raw !== 'string') {
    throw new BadRequestError('ایمیل الزامی است.');
  }
  const email = raw.trim();
  if (!email) {
    throw new BadRequestError('ایمیل الزامی است.');
  }
  if (!isNewsletterAddress(email)) {
    throw new BadRequestError('فرمت ایمیل نامعتبر است.');
  }
  return email;
}
