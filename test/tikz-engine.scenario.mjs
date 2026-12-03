// The TikZ preview against what real papers bring: a preamble the engine's format does not match, labels with
// characters it gets wrong, plots, and a picture reached from its last lines.
export default async function ({ page, goto, scrollTo, assert, waitFor, sleep, shot }) {
  // each picture on screen: the font and text of its labels (the bundled fonts keep their glyphs in a private area)
  const pictures = () => page.$$eval('img.tv-tikz', (imgs) => imgs.map((img) => {
    const svg = new DOMParser().parseFromString(decodeURIComponent(img.src.slice(img.src.indexOf(',') + 1)), 'image/svg+xml');
    return [...svg.querySelectorAll('text')].map((el) => el.getAttribute('font-family') + ':'
      + [...el.textContent].map((c) => { const k = c.codePointAt(0); return k >= 0xf000 && k < 0xf100 ? String.fromCharCode(k - 0xf000) : c; }).join('')).join(' ');
  }));
  const configure = (enabled) => page.evaluate((enabled) => window.postMessage({ type: 'config', data: { tikzPreview: enabled } }, '*'), enabled);
  const change = (from, to) => page.evaluate((from, to) => {
    const v = window.__tv.view, at = v.state.doc.toString().indexOf(from);
    if (at < 0) throw Error('Missing source: ' + from);
    v.dispatch({ changes: { from: at, to: at + from.length, insert: to } });
  }, from, to);
  const errors = () => page.evaluate(() => window.__tv.debugState().tikzError);

  await goto('Finish here.');
  await configure(true);
  const both = await waitFor(async () => { const p = await pictures(); return p.length === 2 && p; }, 20000);
  assert(both, 'both pictures are drawn: ' + await errors());
  if (!both) throw Error('pictures missing');
  const [labels, plot] = both;
  // \renewcommand{\headrulewidth} is fancyhdr's, which the engine does not have; the picture is drawn all the same
  assert(labels.includes('cmr10:Price') && labels.includes('cmr10:up:'), 'a tie in a label is a space: ' + labels);
  assert(labels.includes('cmr10:$5'), 'a dollar sign is drawn, upright');
  assert(labels.includes('msbm10:E'), 'a macro of the document\'s and the amssymb it needs reach the picture');
  assert(/cmmi10:Q/.test(plot) && /cmmi10:P/.test(plot) && /cmr10:\(\$\/kg\)|cmr10:\(\$/.test(plot), 'a pgfplots axis is drawn, with its labels: ' + plot.slice(0, 160));
  const centered = await page.$$eval('.tv-tikz-block', (blocks) => blocks.map((b) => {
    const r = b.getBoundingClientRect(), i = b.querySelector('img').getBoundingClientRect();
    return Math.abs((r.left + r.right) / 2 - (i.left + i.right) / 2) < 2 && r.width > i.width * 2;
  }));
  assert(centered.length === 2 && centered.every(Boolean), 'a picture on lines of its own stands in the middle of the column');
  const rows = await page.evaluate(() => {
    const v = window.__tv.view, top = (el) => Math.round(el.getBoundingClientRect().top);
    const blocks = [...v.dom.querySelectorAll('.tv-tikz-block')];
    // a row that holds nothing but the indentation in front of \begin{tikzpicture}
    return [...v.dom.querySelectorAll('.cm-line')].filter((l) => /^\s+$/.test(l.textContent) && l.getBoundingClientRect().height > 4
      && blocks.some((b) => Math.abs(top(b) - Math.round(l.getBoundingClientRect().bottom)) < 3)).length;
  });
  assert(rows === 0, 'no empty row above a picture that is indented');
  await shot('tikz-engine');

  // click into the indented picture: the cursor lands in its source, not before it
  await page.click('img.tv-tikz');
  const inside = await page.evaluate(() => { const v = window.__tv.view, t = v.state.doc.toString(), h = v.state.selection.main.head, a = t.indexOf('\\begin{tikzpicture}'); return h > a && h < a + 20; });
  assert(inside && (await pictures()).length === 1, 'a click on an indented picture opens its source');
  await goto('Finish here.');
  assert(await waitFor(async () => (await pictures()).length === 2), 'and leaving it draws it again');

  // a tall picture met from below: its first line is far above the screen
  await configure(false);
  const tall = '\\begin{tikzpicture}\n' + Array.from({ length: 90 }, (_, i) => `  \\node at (0,${i % 3}) {n${i % 3}};\n`).join('') + '  \\node at (2,0) {End};\n\\end{tikzpicture}\n\nAfter the tall one.\n';
  await change('Finish here.', 'Finish here.\n\n' + 'A separate paragraph.\n\n'.repeat(60) + tall);
  await scrollTo('\\node at (2,0) {End}', 'start');
  await sleep(300);
  const firstLineAbove = await page.evaluate(() => {
    const v = window.__tv.view, at = v.state.doc.toString().lastIndexOf('\\begin{tikzpicture}');
    return v.lineBlockAt(at).top < v.scrollDOM.scrollTop - v.scrollDOM.clientHeight;
  });
  assert(firstLineAbove, 'the fixture has the picture\'s first line more than a screen above');
  await configure(true);
  assert(await waitFor(async () => (await pictures()).some((p) => p.includes('cmr10:End')), 15000), 'a picture whose last lines are on screen is drawn: ' + await errors());
  await configure(false);
}
