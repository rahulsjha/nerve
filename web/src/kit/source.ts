/**
 * The source text of a generated kit page. The runtime puts it into the page
 * as JSON in `<script type="application/json" id="nerve-kit-source">`
 * (`nerve/artifacts/bundle.py`, `kit_page`). It is data: a page shows it as
 * text, never as markup of the page.
 */

export const SOURCE_BLOCK_ID = 'nerve-kit-source';
/** The element that a generated page draws into. */
export const PAGE_ROOT_ID = 'nerve-kit-page';

export interface PageSource {
  /** The file name of the source in the workspace. */
  name: string;
  text: string;
}

/** The source of the page, or null when the page has none or it is not valid. */
export function readSource(doc: Document = document): PageSource | null {
  const block = doc.getElementById(SOURCE_BLOCK_ID);
  if (!block) return null;
  try {
    const value: unknown = JSON.parse(block.textContent ?? '');
    if (typeof value === 'object' && value !== null) {
      const { name, text } = value as Record<string, unknown>;
      if (typeof name === 'string' && typeof text === 'string') return { name, text };
    }
  } catch {
    // Not JSON: the page has no source.
  }
  return null;
}

/** The element that a page draws into: the page root, or the body. */
export function pageRoot(doc: Document = document): HTMLElement {
  return doc.getElementById(PAGE_ROOT_ID) ?? doc.body;
}

/** Run `start` when the document is parsed. */
export function whenParsed(start: () => void, doc: Document = document): void {
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}
