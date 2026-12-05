import { describe, expect, it } from 'vitest';
import { parseAnswerKey } from '../../src/core/parser/answerKey';
import { splitColumns } from '../../src/core/parser/columns';
import { cropMargins, dropRotated, filterPageItems } from '../../src/core/parser/filters';
import { buildLines } from '../../src/core/parser/lines';
import { PAGE_HEIGHT, PAGE_WIDTH, block, keyPage, singleColumnPage, textItem } from './builders';

describe('filters', () => {
  it('drops rotated and skewed items but keeps upright ones', () => {
    const upright = textItem('keep', 40, 400);
    const diagonal = textItem('drop', 40, 400, [8.5, 8.5, -8.5, 8.5, 40, 400]);
    const vertical = textItem('drop', 40, 400, [0, 10, -10, 0, 40, 400]);
    const skewed = textItem('drop', 40, 400, [10, 0, 2, 10, 40, 400]);
    expect(dropRotated([upright, diagonal, vertical, skewed])).toEqual([upright]);
  });

  it('crops header and footer bands', () => {
    const items = [textItem('header', 40, 770), textItem('body', 40, 400), textItem('footer', 40, 30)];
    expect(cropMargins(items, PAGE_HEIGHT).map((i) => i.str)).toEqual(['body']);
  });

  it('ignores whitespace-only items', () => {
    const page = { pageNumber: 1, width: PAGE_WIDTH, height: PAGE_HEIGHT, items: [textItem('  ', 40, 400)] };
    expect(filterPageItems(page)).toEqual([]);
  });
});

describe('columns', () => {
  const left = block(['left column sample line number one', 'left column sample line number two', 'left column sample line three'], 40);
  const right = block(['right column sample line number one', 'right column sample line number two', 'right column sample line three'], 320);

  it('returns left column before right column', () => {
    const groups = splitColumns([...right, ...left], PAGE_WIDTH);
    expect(groups.map((g) => g.map((i) => i.str.split(' ')[0]))).toEqual([
      ['left', 'left', 'left'],
      ['right', 'right', 'right'],
    ]);
  });

  it('places a full-width title before the columns', () => {
    const title = textItem('A'.repeat(90), 40, 720);
    const groups = splitColumns([...left, ...right, title], PAGE_WIDTH);
    expect(groups).toHaveLength(3);
    expect(groups[0]).toEqual([title]);
  });

  it('falls back to one group without a gutter', () => {
    const page = singleColumnPage(1, ['one line of text', 'another line of text', 'a third line of text']);
    expect(splitColumns(page.items, PAGE_WIDTH)).toHaveLength(1);
    expect(splitColumns([], PAGE_WIDTH)).toEqual([]);
  });
});

describe('lines', () => {
  it('joins items on one baseline and inserts spaces only at real gaps', () => {
    const items = [
      textItem('Hello', 40, 500),
      textItem('wor', 68, 502), // 3pt gap and 2pt baseline drift: same line, needs a space
      textItem('ld', 83, 500), // touching glyph run: no space
    ];
    expect(buildLines(items)).toEqual(['Hello world']);
  });

  it('orders lines top to bottom', () => {
    expect(buildLines([textItem('second', 40, 486), textItem('first', 40, 500)])).toEqual(['first', 'second']);
  });

  it('normalizes decomposed Turkish letters', () => {
    expect(buildLines([textItem('İstanbul', 40, 500)])).toEqual(['İstanbul']);
  });
});

describe('answerKey', () => {
  const regionOf = (answers: string, footnotes: string[] = []) => [
    filterPageItems(keyPage(1, answers, footnotes)),
  ];

  it('reports a number without a letter underneath', () => {
    const { key, warnings } = parseAnswerKey(regionOf('A-C'));
    expect(key.answers.get(1)).toBe('A');
    expect(key.answers.has(2)).toBe(false);
    expect(key.answers.get(3)).toBe('C');
    expect(warnings.join(' ')).toMatch(/question 2/);
  });

  it('reads upper-case footnotes', () => {
    const { key } = parseAnswerKey(
      regionOf('ABCD', ['3. SORUNUN CEVABI B OLARAK GÜNCELLENMİŞTİR', '4. SORU İPTAL EDİLMİŞTİR']),
    );
    expect(key.updated.get(3)).toBe('B');
    expect(key.cancelled.has(4)).toBe(true);
  });
});
