'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useAnalyticsChoice } from '@/shared/consent/useAnalyticsChoice';
import ScrollToTop from '@/components/ui/ScrollToTop';
import { isPopupExcludedPath } from '@/lib/client/popupEngagement';

const SmartCTA = dynamic(() => import('@/components/ui/SmartCTA').then((m) => m.SmartCTA), {
  ssr: false,
});
const ExitIntentPopup = dynamic(
  () => import('@/components/ui/SmartCTA').then((m) => m.ExitIntentPopup),
  { ssr: false },
);
const ConsentBanner = dynamic(() => import('@/components/ui/ConsentBanner'), { ssr: false });
const QuickToolsFAB = dynamic(() => import('@/components/ui/QuickToolsFAB'), { ssr: false });

export default function ClientOverlays() {
  const choice = useAnalyticsChoice();
  const decisionMade = choice === 'granted' || choice === 'denied';
  const pathname = usePathname();
  const isChatWorkspace = pathname === '/ai/chat';
  return (
    <>
      {!isChatWorkspace && decisionMade ? (
        <>
          {!isPopupExcludedPath(pathname) && (
            <>
              <SmartCTA />
              <ExitIntentPopup />
            </>
          )}
          <ScrollToTop />
          <QuickToolsFAB />
        </>
      ) : null}
      <ConsentBanner />
    </>
  );
}
