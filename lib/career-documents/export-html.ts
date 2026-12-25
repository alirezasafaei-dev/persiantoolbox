// Career documents use the same inert reviewed HTML for PDF and Word. Preserve
// inline URLs and explicit breaks without following links or executing markup.
export function careerExportText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent?.replace(/\s+/g, ' ') ?? '';
  }
  if (node.nodeName === 'BR') {
    return '\n';
  }
  const text = Array.from(node.childNodes, careerExportText).join('');
  if (node instanceof HTMLAnchorElement) {
    const url = node.getAttribute('href')?.trim();
    return url && url !== text.trim() ? `${text} (${url})` : text;
  }
  return text;
}

export function isCareerTextBlock(element: Element): boolean {
  return (
    element.matches(
      'h1,h2,h3,p,li,.contact,.links,.summary,.entry-title,.entry-subtitle,.entry-date,.entry-desc,.entry-link,.entry-tech,.tag,.letter-greeting,.letter-date,.letter-recipient,.letter-subject,.letter-body,.signature,.disclaimer',
    ) || !element.children.length
  );
}
