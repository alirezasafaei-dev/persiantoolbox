import { parse, type DefaultTreeAdapterTypes } from 'parse5';

type HtmlNode = DefaultTreeAdapterTypes.ChildNode;
export type HtmlElement = DefaultTreeAdapterTypes.Element;

// Walk a data-only tree. Pasted markup must never enter a browser document.
// Use an explicit stack so deeply nested input does not consume the call stack.
function* descendants(parent: DefaultTreeAdapterTypes.ParentNode) {
  const pending: HtmlNode[] = [...parent.childNodes].reverse();
  while (pending.length) {
    const node = pending.pop();
    if (!node) {
      continue;
    }
    yield node;
    if ('childNodes' in node) {
      for (let i = node.childNodes.length - 1; i >= 0; i--) {
        const child = node.childNodes[i];
        if (child) {
          pending.push(child);
        }
      }
    }
  }
}

export function htmlElements(html: string, names?: string[]) {
  const tags = names && new Set(names);
  const elements: HtmlElement[] = [];
  try {
    for (const node of descendants(parse(html))) {
      if ('tagName' in node && (!tags || tags.has(node.tagName))) {
        elements.push(node);
      }
    }
  } catch {
    return [];
  }
  return elements;
}

export function inDocumentHead(element: HtmlElement) {
  const parent = element.parentNode;
  return !!parent && 'tagName' in parent && parent.tagName === 'head';
}

export function attribute(element: HtmlElement, name: string) {
  return element.attrs.find((item) => item.name === name)?.value;
}

export function elementText(element: HtmlElement) {
  const parts: string[] = [];
  for (const child of descendants(element)) {
    if ('value' in child) {
      parts.push(child.value);
    }
  }
  return parts.join('');
}
