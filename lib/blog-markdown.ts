import { remark } from 'remark';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeSanitize from 'rehype-sanitize';
import rehypeHighlight from 'rehype-highlight';
import rehypeStringify from 'rehype-stringify';

// Drop raw HTML and sanitize the tree before the trusted highlighter emits
// token classes. The client renders this same output during hydration.
const markdown = remark()
  .use(remarkGfm)
  .use(remarkRehype)
  .use(rehypeSanitize)
  .use(rehypeHighlight)
  .use(rehypeStringify);

export function renderBlogMarkdown(content: string): string {
  return String(markdown.processSync(content));
}
