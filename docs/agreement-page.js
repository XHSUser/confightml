/* Preserve the source outside the editable region, including head CSS and attributes. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.agreementPage = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  function contentRange(value) {
    const html = String(value || '');
    const tags = /<!--[\s\S]*?-->|<![^>]*>|<\/?([a-z][\w:-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
    const candidates = [];
    const open = [];
    let match;
    while ((match = tags.exec(html))) {
      if (!match[1]) continue;
      const name = match[1].toLowerCase();
      const closing = /^<\//.test(match[0]);
      if (closing) {
        for (let index = open.length - 1; index >= 0; index -= 1) {
          if (open[index].tag !== name) continue;
          const entry = open[index];
          open.splice(index);
          if (entry.priority) candidates.push({ ...entry, end: match.index });
          break;
        }
        continue;
      }
      const classAttribute = match[0].match(/\sclass\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const classes = (classAttribute?.[1] || classAttribute?.[2] || classAttribute?.[3] || '').split(/\s+/);
      const priority = classes.includes('content') ? 1 : name === 'article' ? 2 : name === 'body' ? 3 : 0;
      if (!/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(name) && !/\/\s*>$/.test(match[0])) {
        open.push({ tag: name, priority, start: tags.lastIndex });
      }
      // Text inside these elements is not HTML markup and may contain fake closing tags.
      if (/^(?:script|style|textarea|title)$/.test(name)) {
        const endTag = new RegExp('</' + name + '\\s*>', 'gi');
        endTag.lastIndex = tags.lastIndex;
        const end = endTag.exec(html);
        if (end) { tags.lastIndex = endTag.lastIndex; open.pop(); }
      }
    }
    candidates.sort((a, b) => a.priority - b.priority || a.start - b.start);
    if (!candidates.length) throw new Error('协议页面中找不到正文区域，无法保存');
    return candidates[0];
  }

  function content(html) {
    const range = contentRange(html);
    return String(html).slice(range.start, range.end);
  }

  function replaceContent(html, nextContent) {
    if (typeof nextContent !== 'string') return String(html);
    const range = contentRange(html);
    return String(html).slice(0, range.start) + nextContent + String(html).slice(range.end);
  }

  function copyTemplate(html, filePath) {
    const stylesheet = `${'../'.repeat(Math.max(1, filePath.split('/').length - 1))}legal/legal.css`;
    return String(html).replace(/(<link\b[^>]*\bhref\s*=\s*)(["'])legal\.css(\?[^"\']*)?\2/gi,
      (_match, prefix, quote, query = '') => `${prefix}${quote}${stylesheet}${query}${quote}`);
  }

  return { contentRange, content, replaceContent, copyTemplate };
});
