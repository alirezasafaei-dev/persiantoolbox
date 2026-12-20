import { createToolOgImage, ogImageContentType, ogImageSize } from '@/lib/og-image';

export const size = ogImageSize;
export const contentType = ogImageContentType;
export const runtime = 'nodejs';

export default function OpenGraphImage() {
  return createToolOgImage('روزشمار تا تاریخ دلخواه', '/date-tools/days-until');
}
