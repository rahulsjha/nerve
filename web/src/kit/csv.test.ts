import { describe, expect, it } from 'vitest';
import { parseCsv } from './csv';

describe('parseCsv', () => {
  it('reads fields, quotes, line breaks in quotes and doubled quotes', () => {
    expect(parseCsv('a,b,c\n1,"x, y","say ""hi"""\r\n2,"two\nlines",\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', 'x, y', 'say "hi"'],
      ['2', 'two\nlines', ''],
    ]);
  });

  it('leaves out a byte order mark and empty lines', () => {
    expect(parseCsv('﻿name\n\nalice\r\rbob')).toEqual([['name'], ['alice'], ['bob']]);
  });

  it('keeps a row of one empty quoted field', () => {
    expect(parseCsv('a\n""\n')).toEqual([['a'], ['']]);
  });

  it('has no rows for an empty text', () => {
    expect(parseCsv('')).toEqual([]);
  });
});
