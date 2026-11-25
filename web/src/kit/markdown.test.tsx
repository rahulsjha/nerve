import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MarkdownPage } from './markdown';

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function show(text: string) {
  return render(<MarkdownPage source={{ name: 'report.md', text }} />);
}

describe('the Markdown page', () => {
  it('draws Markdown with GitHub tables and code colors', () => {
    const { container } = show('# Report\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```js\nconst x = 1;\n```\n\n- [x] done');
    expect(screen.getByRole('heading', { level: 1, name: 'Report' })).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(container.querySelector('code.hljs .hljs-keyword')).toHaveTextContent('const');
    expect(screen.getByRole('checkbox')).toBeChecked();
  });

  it('runs no raw HTML of the source and shows no image', () => {
    const { container } = show('Hi <script>window.bad = 1</script> <img src=x onerror="window.bad=2"> <iframe src="https://example.com"></iframe>\n\n![chart](https://example.com/c.png)');
    expect(container.querySelector('article script, article img, article iframe')).toBeNull();
    expect(screen.getByText('[chart]')).toBeInTheDocument();
    expect((window as unknown as { bad?: number }).bad).toBeUndefined();
  });

  it('shows a diagram or chart block as code', () => {
    const { container } = show('```mermaid\ngraph TD; A-->B\n```\n\n```vega-lite\n{"mark": "bar"}\n```');
    const blocks = Array.from(container.querySelectorAll('pre code')).map(c => c.textContent);
    expect(blocks).toEqual(['graph TD; A-->B\n', '{"mark": "bar"}\n']);
    expect(container.querySelector('svg')).toBeNull();
  });

  it('removes an unsafe link address and opens other links in a new tab', () => {
    show('[bad](javascript:alert(1)) [site](https://example.com) [part](#notes)');
    expect(screen.getByText('bad').closest('a')!.getAttribute('href') ?? '').not.toMatch(/javascript/i);
    expect(screen.getByText('site').closest('a')).toHaveAttribute('target', '_blank');
    expect(screen.getByText('part').closest('a')).not.toHaveAttribute('target');
  });

  it('asks the host for the download and starts none itself', async () => {
    const post = vi.fn();
    const parent = { postMessage: post };
    vi.spyOn(window, 'parent', 'get').mockReturnValue(parent as unknown as Window);
    show('text');
    const button = screen.getByRole('button', { name: 'Download' });
    expect(button).toHaveAttribute('title', 'Download the Markdown file');
    await userEvent.click(button);
    expect(post).toHaveBeenCalledWith({ channel: 'nerve-artifact', v: 1, type: 'download' }, '*');
    expect(document.querySelector('a[download]')).toBeNull();
  });
});
