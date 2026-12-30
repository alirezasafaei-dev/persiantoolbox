import { getCspNonce } from '@/lib/csp';
import { buildHowToJsonLd } from '@/lib/seo-utils';
import dynamic from 'next/dynamic';
import ToolPageShell from '@/components/ui/ToolPageShell';
import { buildMetadata } from '@/lib/seo';
import { getToolByPathOrThrow } from '@/lib/tools-registry';

const ImageBackgroundRemover = dynamic(() =>
  import('@/components/features/image-tools/image-background-remover').then((m) => m.default),
);

const tool = getToolByPathOrThrow('/image-tools/image-background-remover');

export const metadata = buildMetadata({
  title: tool.title,
  description: tool.description,
  path: tool.path,
  keywords: tool.keywords,
});

export default async function BackgroundRemoverRoute() {
  const nonce = await getCspNonce();
  const howTo = buildHowToJsonLd(tool.title, tool.description, tool.content?.steps ?? []);
  return (
    <ToolPageShell tool={tool}>
      <script
        id="image-background-remover-howto"
        type="application/ld+json"
        nonce={nonce ?? undefined}
        dangerouslySetInnerHTML={{ __html: JSON.stringify(howTo).replace(/</g, '\\u003c') }}
      />
      <ImageBackgroundRemover />
    </ToolPageShell>
  );
}
