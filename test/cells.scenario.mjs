// Editing a table cell that holds a paragraph: the field shows all of its source, as wide as the cell, and
// writes back what was typed and nothing else. A cell that holds a number keeps its small field.
export default async function ({ page, assert, sleep, shot, state }) {
  const doc = () => page.evaluate(() => window.__tv.view.state.doc.toString());
  const cellBox = (text) => page.evaluate((text) => {
    const td = [...document.querySelectorAll('.tv-tablewrap.tv-editable td[data-c]')].find((x) => x.textContent.includes(text));
    if (!td) return null;
    td.scrollIntoView({ block: 'center' });
    const r = td.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, text: td.textContent };
  }, text);
  const click = async (text) => { const b = await cellBox(text); if (!b) throw Error('no cell showing ' + text); await page.mouse.click(b.x, b.y); await sleep(150); return b; };
  const field = () => page.$eval('.tv-cell-input', (e) => {
    const r = e.getBoundingClientRect();
    return { tag: e.tagName, value: e.value, w: r.width, h: r.height, rowH: parseFloat(getComputedStyle(e).lineHeight), cut: e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2, start: e.selectionStart, end: e.selectionEnd };
  }).catch(() => null);
  const before = await doc();
  const para = 'Describe the extract we hold: years, coverage and identifiers, the coding of occupations\nand industries, and the access terms. Confirm the leave-spell fields by year.\nThe secure environment comes last.';

  // the rule written after the last row is the table's bottom edge, not text of the cell
  const shown = await cellBox('Describe the extract');
  assert(shown && !shown.text.includes('bottomrule') && shown.text.trim().endsWith('comes last.'), 'a \\bottomrule after the last cell is not drawn as text of it');
  assert(await page.evaluate(() => !!document.querySelector('.tv-table tr.tv-rule-bottom-heavy')), 'it is the bottom edge of the table');

  // a paragraph in a cell: all of it, as wide as the cell
  await click('Describe the extract');
  let f = await field();
  assert(f && f.tag === 'TEXTAREA' && f.value === para, 'the field holds the source of the cell, line breaks and all, without the rule: ' + JSON.stringify(f && f.value.slice(-40)));
  assert(f.w >= shown.w * 0.9, 'it is as wide as the cell was (' + Math.round(f.w) + ' of ' + Math.round(shown.w) + 'px)');
  const inside = await page.evaluate(() => { const e = document.querySelector('.tv-cell-input').getBoundingClientRect(), w = document.querySelector('.tv-cell-input').closest('.tv-tablewrap').getBoundingClientRect(); return e.left >= w.left - 1 && e.right <= w.right + 1; });
  assert(inside, 'and no wider than the table: its border is whole');
  assert(f.h >= 2.5 * f.rowH && !f.cut, 'and as tall as its text: nothing of it is out of sight (' + Math.round(f.h) + 'px, rows of ' + f.rowH + ')');
  assert(f.start === para.length && f.end === para.length, 'the caret is at the end, not on a selection that the next key would replace');
  await shot('cells-paragraph');
  await page.keyboard.press('Escape');
  await click('Describe the extract');
  await page.keyboard.press('Enter');                 // commit as it is
  await sleep(200);
  assert(await doc() === before, 'opened and closed without a change, the source is untouched');
  await page.keyboard.press('Escape');

  // typing lands in the source; the lines of the source stay as they were
  await click('Describe the extract');
  await page.keyboard.type(' Added.');
  await page.keyboard.press('Tab');
  await sleep(200);
  let now = await doc();
  assert(now === before.replace('comes last.\\bottomrule', 'comes last. Added.\\bottomrule'), 'what is typed is added; the line breaks and the rule stay where they were');
  await page.keyboard.press('Escape');

  // the arrow keys move through the text first, and leave the cell from its first place
  await click('Describe the extract');
  await page.keyboard.press('ArrowUp');
  await sleep(80);
  f = await field();
  assert(f && f.value.startsWith('Describe') && f.start < f.value.length, 'ArrowUp moves up within a text of several rows');
  for (let k = 0; k < 8 && (await field()).start > 0; k++) await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await sleep(200);
  f = await field();
  assert(f && f.value === '\\textbf{Hugo --- RAIS, Aim 1}', 'and from its first place goes to the cell above: ' + JSON.stringify(f && f.value));
  assert(f.h < 2 * f.rowH + 8, 'a short cell gets one row');
  await page.keyboard.press('Escape');

  // Alt+Enter is a line break in the source
  await click('Describe the extract');
  await page.keyboard.down('Alt'); await page.keyboard.press('Enter'); await page.keyboard.up('Alt');
  await page.keyboard.type('One more line.');
  f = await field();
  assert(f && f.value.endsWith('Added.\nOne more line.') && !f.cut, 'Alt+Enter starts a new line in the field, which grows with it');
  await page.keyboard.press('Enter');
  await sleep(200);
  now = await doc();
  assert(now.includes('comes last. Added.\nOne more line.\\bottomrule'), 'and in the source');
  await page.keyboard.press('Escape');

  // a number keeps its small field and its spreadsheet keys
  await click('0.12');
  f = await field();
  assert(f && f.value === '0.12' && f.w < 120 && f.h < 2 * f.rowH + 8, 'a number gets a field its own size (' + Math.round(f.w) + 'px)');
  assert(f.start === 0 && f.end === 4, 'selected, to be typed over');
  await page.keyboard.press('ArrowDown');
  await sleep(200);
  f = await field();
  assert(f && f.value === '0.03', 'ArrowDown goes to the cell below');
  await page.keyboard.type('0.05');
  await page.keyboard.press('Enter');
  await sleep(200);
  assert((await doc()).includes('Control & 0.05 \\\\'), 'and what is typed replaces the number');
  await page.keyboard.press('Escape');

  // rows that a macro of the document writes: \trow{H1}{where}{what} is a row of three cells
  const tasks = () => page.evaluate(() => {
    const t = [...document.querySelectorAll('table.tv-table')].find((x) => x.textContent.includes('Tasks'));
    return t ? { rows: [...t.rows].map((r) => [...r.cells].map((c) => c.textContent.trim())), width: t.getBoundingClientRect().width, bold: !!t.rows[1].cells[0].querySelector('b, strong, .tv-b, [style*="bold"]') || getComputedStyle(t.rows[1].cells[0].firstElementChild || t.rows[1].cells[0]).fontWeight >= 600 } : null;
  });
  let tk = await tasks();
  assert(tk && tk.rows.length === 4 && tk.rows[1].join('|') === 'H1|RAIS paragraph|Write two to four sentences: years, coverage, identifiers, coding, and the terms of access and storage.',
    'each call of the macro is a row of the table, its arguments the cells: ' + JSON.stringify(tk && tk.rows[1]));
  assert(tk.rows[2].join('|') === 'H2|Table 2|Fill three years.' && tk.rows[3].join('|') === 'H3||Check the census result.', 'two calls on one line are two rows; an empty argument is an empty cell');
  assert(tk.bold, 'a cell shows what the macro makes of its argument (\\textbf{#1})');
  const wide = tk.width;
  await click('Write two to four sentences');
  f = await field();
  assert(f && f.value === 'Write two to four sentences: years, coverage, identifiers, coding, and the terms of access and storage.', 'a cell opens on its argument, and on nothing else of the row: ' + JSON.stringify(f && f.value.slice(0, 40)));
  assert(f.h >= 1.8 * f.rowH && !f.cut && Math.abs((await tasks()).width - wide) < 3, 'in a field as wide as its column: the table keeps its width (' + Math.round((await tasks()).width) + ' of ' + Math.round(wide) + 'px)');
  await page.keyboard.type(' Done.');
  await page.keyboard.press('Tab');
  await sleep(200);
  now = await doc();
  assert(now.includes('\\trow{H1}{RAIS paragraph}{Write two to four sentences: years, coverage, identifiers, coding, and the terms of access and storage. Done.}\n\\trow{H2}'), 'what is typed goes into that argument');
  f = await field();
  assert(f && f.value === 'H2', 'Tab goes on to the next cell, the first of the next row: ' + JSON.stringify(f && f.value));
  await page.keyboard.type('H2b');
  for (let k = 0; k < 3; k++) { await page.keyboard.press('Tab'); await sleep(200); }      // each opens the next cell once the table is redrawn
  f = await field();
  assert(f && f.value === 'H3' && (await doc()).includes('\\trow{H2b}{Table 2}{Fill three years.}\\trow{H3}{}'), 'the argument a macro wraps (\\textbf{#1}) is edited as itself');
  await page.keyboard.press('Tab');
  await sleep(200);
  f = await field();
  assert(f && f.value === '', 'an empty argument is an empty cell to type in');
  await page.keyboard.type('Preliminary');
  await page.keyboard.down('Control'); await page.keyboard.press('Enter'); await page.keyboard.up('Control');
  await sleep(250);
  await page.keyboard.type('H4');
  await page.keyboard.press('Enter');
  await sleep(200);
  now = await doc();
  assert(now.includes('\\trow{H3}{Preliminary}{Check the census result.}\n\\trow{H4}{}{}\n\\bottomrule'), 'Ctrl+Enter adds a row as another call of the macro: ' + JSON.stringify(now.slice(now.indexOf('\\trow{H3}'), now.indexOf('\\trow{H3}') + 70)));
  tk = await tasks();
  assert(tk.rows.length === 5 && tk.rows[4][0] === 'H4', 'which is drawn as the new last row');
  await page.keyboard.press('Escape');
  assert((await state()).errors.length === 0, 'no script errors');
}
