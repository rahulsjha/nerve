import type { ReactNode } from 'react';
import ReactMarkdown, { type Options } from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import { postToHost } from './channel';
import type { PageSource } from './source';

/**
 * The Markdown page: the Markdown renderer of the chat (react-markdown with
 * GitHub tables, task lists and code colors), without the blocks that the
 * chat draws as diagrams, charts or widgets: such a block is shown as code.
 *
 * react-markdown renders no raw HTML of the source, and removes unsafe
 * addresses such as `javascript:`. A link opens in a new tab (a frame of
 * the kit cannot open one, so it does nothing there), and a link to `#id`
 * moves in the page. An image shows its alt text: a page loads no file.
 *
 * The download button sends `download` to the host, which downloads the
 * source file of the bundle (`source.md`).
 */

const REMARK_PLUGINS: NonNullable<Options['remarkPlugins']> = [remarkGfm];
const REHYPE_PLUGINS: NonNullable<Options['rehypePlugins']> = [rehypeHighlight];

function Anchor({ href, children }: { href?: string; children?: ReactNode }) {
  if (href?.startsWith('#')) return <a href={href}>{children}</a>;
  return <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
}

function Picture({ alt }: { alt?: string }) {
  return <span className="nk-md-image">{alt ? `[${alt}]` : '[image]'}</span>;
}

const COMPONENTS: Options['components'] = { a: Anchor, img: Picture };

export function MarkdownPage({ source }: { source: PageSource | null }) {
  if (!source) return <p className="nk-empty">This page has no text.</p>;
  return (
    <div className="nk-md-page">
      <div className="nk-toolbar nk-md-toolbar">
        <button
          type="button"
          className="nk-button"
          title="Download the Markdown file"
          onClick={() => postToHost({ type: 'download' })}
        >
          Download
        </button>
      </div>
      <article className="nk-md">
        <ReactMarkdown remarkPlugins={REMARK_PLUGINS} rehypePlugins={REHYPE_PLUGINS} components={COMPONENTS}>
          {source.text}
        </ReactMarkdown>
      </article>
    </div>
  );
}
