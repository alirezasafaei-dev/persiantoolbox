import { createToolOgImage, ogImageContentType, ogImageSize } from '@/lib/og-image';

export const size = ogImageSize;
export const contentType = ogImageContentType;
export const runtime = 'nodejs';

export default function OpenGraphImage() {
  return createToolOgImage('تبدیل واحد زمان', '/date-tools/duration-converter');
}
