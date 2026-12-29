import { getCspNonce } from '@/lib/csp';
import { buildHowToJsonLd } from '@/lib/seo-utils';
import dynamic from 'next/dynamic';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const ImageToQRPage = dynamic(() =>
  import('@/components/features/validation-tools/ImageToQR').then((m) => m.default),
);

const tool = getToolByPathOrThrow('/validation-tools/image-to-qr');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default async function ImageToQRRoute() {
  const nonce = await getCspNonce();
  const howTo = buildHowToJsonLd(tool.title, tool.description, tool.content?.steps ?? []);
  return (
    <ToolPageShell tool={tool}>
      <script
        id="image-to-qr-howto"
        type="application/ld+json"
        nonce={nonce ?? undefined}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(howTo).replace(/</g, '\\u003c') }}
      />
      <ImageToQRPage />
    </ToolPageShell>
  );
}
