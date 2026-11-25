import { connectPage, postToHost } from './channel';
import { parseCsv, TableTooLarge } from './csv';
import { sourceTooLarge, type PageSource } from './source';

/**
 * The table page: the rows of a CSV source, with a search, a sort by each
 * column and the count of rows. Each value goes into the page as text
 * (`textContent`), never as markup.
 *
 * The download button sends `download` to the host: the page is in a frame
 * that cannot start a download, so the host downloads the source file of
 * the bundle (`data.csv`), the whole file.
 */

type Order = 'ascending' | 'descending' | 'none';

/**
 * A number as a table shows it: digits with an optional sign, currency
 * sign, thousands commas, decimals, exponent and a percent sign.
 */
const NUMBER = /^[+-]?[$€£]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+-]?\d+)?%?$/;

/** The number of a value, or null for a value that is not a number. */
export function numberOf(value: string): number | null {
  const text = value.trim();
  if (!NUMBER.test(text)) return null;
  const n = Number(text.replace(/[$€£,%]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function plural(n: number, word: string): string {
  return `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
}

/** The count text: "214 rows", or "8 of 214 rows" while a search hides rows. */
export function countText(shown: number, total: number): string {
  return shown === total ? plural(total, 'row') : `${shown.toLocaleString('en-US')} of ${plural(total, 'row')}`;
}

function element<K extends keyof HTMLElementTagNameMap>(
  doc: Document, tag: K, className?: string, text?: string,
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export interface TablePage {
  /** The rows as they are shown, in order. */
  shownRows(): string[][];
  close(): void;
}

/** Draw the table of `source` into `root`, and connect the page to its host. */
export function startTable(root: HTMLElement, source: PageSource | null, win: Window = window): TablePage {
  const doc = root.ownerDocument;
  const connection = connectPage(() => ({ type: 'ready', kind: 'table', canPrint: false }), undefined, win);
  if (source) doc.title = source.name;
  root.replaceChildren();
  const tooLarge = source ? sourceTooLarge(source) : null;
  if (tooLarge) {
    root.append(element(doc, 'p', 'nk-empty', tooLarge));
    return { shownRows: () => [], close: () => connection.close() };
  }
  let all: string[][];
  try {
    all = source ? parseCsv(source.text) : [];
  } catch (e) {
    if (!(e instanceof TableTooLarge)) throw e;
    root.append(element(doc, 'p', 'nk-empty', e.message));
    return { shownRows: () => [], close: () => connection.close() };
  }
  if (all.length === 0) {
    root.append(element(doc, 'p', 'nk-empty', source ? 'The CSV file has no rows.' : 'This page has no table.'));
    return { shownRows: () => [], close: () => connection.close() };
  }

  const header = all[0];
  const body = all.slice(1);
  const width = Math.max(...all.map(row => row.length));
  const names = Array.from({ length: width }, (_, i) => header[i]?.trim() ? header[i] : `Column ${i + 1}`);
  const cells = body.map(row => Array.from({ length: width }, (_, i) => row[i] ?? ''));
  const numeric = names.map((_, i) => {
    const values = cells.map(row => row[i]).filter(v => v.trim() !== '');
    return values.length > 0 && values.every(v => numberOf(v) !== null);
  });
  const lower = cells.map(row => row.map(v => v.toLowerCase()));

  let query = '';
  let sortColumn = -1;
  let order: Order = 'none';
  let shown: number[] = [];

  const page = element(doc, 'div', 'nk-table');
  const bar = element(doc, 'div', 'nk-toolbar');
  const search = element(doc, 'input', 'nk-search');
  search.type = 'search';
  search.placeholder = `Search in ${plural(cells.length, 'row')}`;
  search.setAttribute('aria-label', 'Search the table');
  const count = element(doc, 'span', 'nk-count');
  count.setAttribute('aria-live', 'polite');
  const download = element(doc, 'button', 'nk-button', 'Download CSV');
  download.type = 'button';
  download.title = 'Download the whole CSV file';
  download.addEventListener('click', () => postToHost({ type: 'download' }, win));
  bar.append(search, count, download);

  const scroll = element(doc, 'div', 'nk-scroll');
  const table = element(doc, 'table');
  if (source) table.setAttribute('aria-label', source.name);
  const head = element(doc, 'thead');
  const headRow = element(doc, 'tr');
  const headers = names.map((name, i) => {
    const th = element(doc, 'th');
    th.scope = 'col';
    th.setAttribute('aria-sort', 'none');
    if (numeric[i]) th.classList.add('nk-number');
    const button = element(doc, 'button', 'nk-sort', name);
    // The sort arrow is a picture of aria-sort: not part of the name.
    const mark = element(doc, 'span', 'nk-sort-mark');
    mark.setAttribute('aria-hidden', 'true');
    button.append(mark);
    button.type = 'button';
    button.title = `Sort by ${name}`;
    button.addEventListener('click', () => sortBy(i));
    th.append(button);
    headRow.append(th);
    return th;
  });
  head.append(headRow);
  const tbody = element(doc, 'tbody');
  table.append(head, tbody);
  scroll.append(table);
  page.append(bar, scroll);
  root.append(page);

  function compare(a: number, b: number): number {
    const x = cells[a][sortColumn];
    const y = cells[b][sortColumn];
    let result: number;
    if (numeric[sortColumn]) {
      // Empty values go last in both orders.
      const nx = numberOf(x);
      const ny = numberOf(y);
      if (nx === null || ny === null) return nx === ny ? a - b : nx === null ? 1 : -1;
      result = nx - ny;
    } else {
      result = x.localeCompare(y, undefined, { numeric: true, sensitivity: 'base' });
    }
    if (order === 'descending') result = -result;
    return result || a - b;
  }

  function draw(): void {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    shown = [];
    for (let i = 0; i < cells.length; i++) {
      if (words.every(word => lower[i].some(value => value.includes(word)))) shown.push(i);
    }
    if (order !== 'none' && sortColumn >= 0) shown.sort(compare);
    const rows = doc.createDocumentFragment();
    for (const index of shown) {
      const tr = element(doc, 'tr');
      cells[index].forEach((value, i) => {
        const td = element(doc, 'td', numeric[i] ? 'nk-number' : undefined, value);
        tr.append(td);
      });
      rows.append(tr);
    }
    tbody.replaceChildren(rows);
    count.textContent = countText(shown.length, cells.length);
    headers.forEach((th, i) => th.setAttribute('aria-sort', i === sortColumn ? order : 'none'));
  }

  function sortBy(column: number): void {
    if (column !== sortColumn) {
      sortColumn = column;
      order = 'ascending';
    } else {
      order = order === 'ascending' ? 'descending' : order === 'descending' ? 'none' : 'ascending';
    }
    draw();
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  search.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      query = search.value;
      draw();
    }, cells.length > 2000 ? 150 : 0);
  });

  draw();
  return {
    shownRows: () => shown.map(i => cells[i]),
    close: () => {
      clearTimeout(timer);
      connection.close();
    },
  };
}
