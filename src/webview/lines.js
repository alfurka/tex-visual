// Source line numbers in the left margin of the page, as on a manuscript set with lineno.
//
// A gutter numbers blocks, and here a block is not a line: a paragraph is filled from several
// source lines, a heading sits below the top of its own block, a table stands for forty lines.
// So the numbers are measured instead. Each source line is numbered beside the row of text it
// begins on; where two begin on one row the first is shown, unless the cursor is in the other.
import { EditorView, layer, BlockType } from '@codemirror/view';
import { focusField } from './decorate.js';

const PAD = 8;          // what a table, a figure or a display leaves above its first row

class LineNo {
  constructor(n, x, y, active) { this.n = n; this.x = x; this.y = y; this.active = active; }
  eq(o) { return o.n === this.n && o.x === this.x && o.y === this.y && o.active === this.active; }
  draw() { return this.place(document.createElement('div')); }
  update(el) { this.place(el); return true; }
  place(el) {
    el.className = this.active ? 'tv-lineno tv-lineno-active' : 'tv-lineno';
    el.textContent = this.n;
    el.style.left = this.x + 'px';
    el.style.top = this.y + 'px';
    return el;
  }
}

function markers(view) {
  const { state } = view, doc = state.doc;
  const round = (v) => Math.round(v * 10) / 10;
  // the layer is laid out in the scroller's own coordinates
  const sr = view.scrollDOM.getBoundingClientRect();
  const left0 = sr.left - view.scrollDOM.scrollLeft * view.scaleX;
  const top0 = sr.top - view.scrollDOM.scrollTop * view.scaleY;
  // the numbers end where the lines of text begin; the gap between them is the stylesheet's
  const content = view.contentDOM.getBoundingClientRect();
  const x = round(content.left + parseFloat(getComputedStyle(view.contentDOM).paddingLeft) * view.scaleX - left0);
  const active = state.field(focusField) ? doc.lineAt(state.selection.main.head).number : 0;
  const rowHeight = view.defaultLineHeight * view.scaleY;
  const out = [];

  const text = (b) => {
    let row = null;       // the row of text the last number of this block is on
    for (let pos = b.from; pos <= b.to;) {
      const line = doc.lineAt(pos);
      pos = line.to + 1;
      const r = view.coordsAtPos(line.from, 1);
      if (!r) continue;
      const mid = (r.top + r.bottom) / 2;
      if (row && mid > row.top && mid < row.bottom) {
        if (line.number === active) out[out.length - 1] = new LineNo(line.number, x, out[out.length - 1].y, true);
        continue;
      }
      row = r;
      out.push(new LineNo(line.number, x, round(mid - top0), line.number === active));
    }
  };
  // a widget that stands for source lines carries the number of the first: beside its middle
  // when it is a row or two (a display, the folded preamble), beside its first row otherwise
  const widget = (b) => {
    const top = view.documentTop + b.top * view.scaleY, h = b.height * view.scaleY;
    const mid = top + (h <= 3.2 * rowHeight ? h / 2 : PAD + rowHeight / 2);
    out.push(new LineNo(doc.lineAt(b.from).number, x, round(mid - top0), false));
  };
  for (const block of view.viewportLineBlocks) {
    for (const b of Array.isArray(block.type) ? block.type : [block]) {
      if (b.type === BlockType.Text) text(b);
      else if (b.widget && b.length > 0 && b.height > 0) widget(b);
    }
  }
  return out;
}

export const lineNumbers = [
  layer({
    above: false,
    class: 'tv-linenos',
    update: (u) => u.docChanged || u.selectionSet || u.viewportChanged ||
      u.startState.field(focusField) !== u.state.field(focusField),
    markers,
  }),
  EditorView.editorAttributes.of({ class: 'tv-numbered' }),
];
