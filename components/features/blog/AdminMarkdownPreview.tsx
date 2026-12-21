'use client';

import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

export default function AdminMarkdownPreview({ content }: { content: string }) {
  return (
    <Markdown
      skipHtml
      remarkPlugins={[remarkGfm]}
      components={{
        // Do not fetch author-supplied images from the admin session.
        img: ({ alt }) => <span>{alt ? `تصویر ${alt}` : 'تصویر'}</span>,
        a: ({ children, href }) =>
          href ? (
            <a
              href={href}
              rel="noopener noreferrer"
              target="_blank"
              className="text-primary underline"
            >
              {children}
            </a>
          ) : (
            <span>{children}</span>
          ),
      }}
    >
      {content}
    </Markdown>
  );
}
