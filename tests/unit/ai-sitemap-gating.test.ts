import { afterEach, describe, expect, it, vi } from 'vitest';
import sitemap from '@/app/sitemap';
import { footerPageLinks, utilityGroups } from '@/lib/navigation';

afterEach(() => vi.unstubAllEnvs());

describe('AI search indexability', () => {
  it.each([
    ['false', 'false', 'false'],
    ['false', 'true', 'true'],
    ['true', 'false', 'true'],
    ['true', 'true', 'false'],
    ['true', 'true', 'true'],
  ])(
    'keeps the catalog discoverable with chat=%s billing=%s image=%s',
    async (chat, billing, image) => {
      vi.stubEnv('FEATURE_AI_CHAT_ENABLED', chat);
      vi.stubEnv('AI_CLOUDFLARE_FREE_PLAN_CONFIRMED', billing);
      vi.stubEnv('IMAGE_GENERATION_ENABLED', image);

      const urls = (await sitemap()).map((item) => new URL(item.url).pathname);
      expect(urls.filter((url) => url === '/ai')).toHaveLength(1);
      expect(urls).toContain('/blog/api-key-security');
      expect(urls.includes('/ai/chat')).toBe(chat === 'true' && billing === 'true');
      expect(utilityGroups.flatMap((group) => group.items)).toContainEqual(
        expect.objectContaining({ href: '/ai' }),
      );
      expect(footerPageLinks).toContainEqual(expect.objectContaining({ href: '/ai' }));
    },
  );
});
