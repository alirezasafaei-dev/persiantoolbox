// Shared by filenames, cached index entries, links, feed URLs and the editor.
export function isBlogSlug(slug: unknown): slug is string {
  return typeof slug === 'string' && /^[a-zA-Z0-9_-]+$/.test(slug);
}

export function blogPostPath(slug: string) {
  return isBlogSlug(slug) ? `/blog/${encodeURIComponent(slug)}` : '/blog';
}
