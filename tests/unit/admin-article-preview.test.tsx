import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import AdminMarkdownPreview from '@/components/features/blog/AdminMarkdownPreview';

it('previews Markdown as React content without loading arbitrary HTML or external images', () => {
  const content = [
    '## پیش‌نمایش',
    '**نمونه** و [راهنما](/tools)',
    '<iframe title="raw preview"></iframe>',
    '![نشانی نمونه](https://example.invalid/preview.png)',
    '[ناشناخته](custom-scheme:value)',
    '| الف | ب |\n| --- | --- |\n| ۱ | ۲ |',
  ].join('\n\n');
  const { container } = render(<AdminMarkdownPreview content={content} />);
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('پیش‌نمایش');
  expect(screen.getByRole('link', { name: 'راهنما' })).toHaveAttribute('href', '/tools');
  expect(screen.getAllByRole('link')).toHaveLength(1);
  expect(screen.getByRole('table')).toHaveTextContent('۱');
  expect(container.querySelector('iframe, img, script')).toBeNull();
});
