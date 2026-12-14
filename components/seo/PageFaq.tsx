import FaqSchema from '@/components/seo/FaqSchema';
import { getCspNonce } from '@/lib/csp';
import FAQSection from '@/shared/ui/FAQSection';

type Props = {
  id: string;
  items: { question: string; answer: string }[];
};

export default async function PageFaq({ id, items }: Props) {
  const nonce = await getCspNonce();
  return (
    <>
      <FaqSchema id={id} faq={items} nonce={nonce ?? undefined} />
      <FAQSection items={items} className="mt-8" />
    </>
  );
}
