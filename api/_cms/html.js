// Small helpers shared by the page generator.

const esc = (v) => String(v == null ? '' : v)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Safe inside a <script> block.
const scriptJson = (v, indent) => JSON.stringify(v, null, indent)
  .replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

// Replaces the text between two markers, keeping both markers.
function replaceBetween(html, start, end, content, label) {
  const from = html.indexOf(start);
  const to = from < 0 ? -1 : html.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`Page layout changed: could not find ${label || start}`);
  return html.slice(0, from + start.length) + content + html.slice(to);
}

module.exports = { esc, scriptJson, replaceBetween };
