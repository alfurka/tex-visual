// The random edits of fuzz.scenario.mjs with the view of changes on: every edit is compared with the text the
// document started as, and nothing may throw or slow the typing down.
import fuzz from './fuzz.scenario.mjs';

export default async function (t) {
  await t.page.evaluate(() => window.postMessage({ type: 'diffBase', text: window.__tv.view.state.doc.toString() }, '*'));
  await t.sleep(150);
  await fuzz(t);
  const st = await t.state();
  t.assert(st.changes.base && st.changes.count > 0, 'the changes were followed all along (' + st.changes.count + ' at the end)');
  t.assert(st.errors.length === 0, 'no script errors with the view of changes on');
}
