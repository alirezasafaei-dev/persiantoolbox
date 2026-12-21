import matter from 'gray-matter';

type BlogDocument = { data: Record<string, unknown>; content: string };

// Only plain YAML front matter is part of the blog format. Do not let a
// language hint in a document select an alternate gray-matter engine.
export function parseBlogDocument(source: string): BlogDocument {
  const input = source.replace(/^\uFEFF/, '');
  const end = input.indexOf('\n---', 3);
  if (!/^---\r?\n/.test(input) || end < 0 || !/^(?:\r?\n|$)/.test(input.slice(end + 4))) {
    throw new Error('Invalid blog front matter');
  }
  const { data, content } = matter(input, { language: 'yaml' });
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Object.keys(data).length) {
    throw new Error('Missing blog metadata');
  }
  return { data, content };
}

export function writeBlogDocument({ data, content }: BlogDocument): string {
  // A string argument is itself parsed by gray-matter. The object form keeps
  // any delimiters in the Markdown body separate from the metadata.
  const rendered = matter.stringify({ content }, data, { language: 'yaml' });
  return content.endsWith('\n') ? rendered : rendered.slice(0, -1);
}

export function blogMetadata(slug: string, data: Record<string, unknown>) {
  const text = (key: string, fallback = '') => {
    const value = data[key];
    return typeof value === 'string' ? value : fallback;
  };
  return {
    slug,
    title: text('title', slug),
    date: text('date'),
    category: text('category', 'عمومی'),
    tags: Array.isArray(data['tags'])
      ? data['tags'].filter((item): item is string => typeof item === 'string')
      : [],
    description: text('description'),
    published: data['published'] === true,
    author: text('author'),
    coverImage: text('coverImage'),
  };
}

type BlogEdit = Partial<Omit<ReturnType<typeof blogMetadata>, 'date' | 'slug'>> & {
  slug: string;
  content?: string;
};

// Whitelist editable fields. Dates, FAQ, credit and series data come only
// from the existing document or from the server when creating a post.
export function readBlogEdit(input: unknown): BlogEdit | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return null;
  }
  const data = input as Record<string, unknown>;
  if (typeof data['slug'] !== 'string') {
    return null;
  }
  const edit: BlogEdit = { slug: data['slug'] };
  for (const key of [
    'title',
    'category',
    'description',
    'author',
    'content',
    'coverImage',
  ] as const) {
    const value = data[key];
    if (value === undefined) {
      continue;
    }
    if (typeof value !== 'string' || (key === 'title' && !value.trim())) {
      return null;
    }
    edit[key] = value;
  }
  const tags = data['tags'];
  if (tags !== undefined) {
    if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === 'string')) {
      return null;
    }
    edit.tags = tags;
  }
  if (data['published'] !== undefined) {
    if (typeof data['published'] !== 'boolean') {
      return null;
    }
    edit.published = data['published'];
  }
  return edit;
}
