/** Splits report sheets into fixed-size pages, each with its own footer. Browsers can't be trusted to repeat a footer:
 *  Safari repeats neither table footers nor fixed elements. The source is static, so its nodes are simply copied. */
const WHOLE = new Set(['P', 'LI', 'TR', 'THEAD', 'H1', 'H2', 'H3', 'H4', 'DL']);
const isHeading = (n: Element | null): boolean => !!n && (/^H[1-4]$/.test(n.tagName) || n.classList.contains('scenario-name') || n.classList.contains('lead'));
/** Only a repeated table head counts as nothing. */
const isEmpty = (n: Element) => [...n.children].every(c => c.tagName === 'THEAD') && !(n.childElementCount === 0 && n.textContent);

export function paginate(source: HTMLElement, out: HTMLElement): number {
  out.replaceChildren();
  // Only the page being filled is in the document, so measuring stays fast however long the report is.
  const doc = source.ownerDocument, pages: HTMLElement[] = [], done = doc.createDocumentFragment();
  const el = (cls: string, parent: HTMLElement) => { const d = doc.createElement('div'); d.className = cls; parent.append(d); return d; };

  for (const sheet of source.querySelectorAll<HTMLElement>(':scope .sheet-src')) {
    let body!: HTMLElement;
    /** Open containers: the source element and its copy on the current page. */
    let open: { from: Element; copy: Element }[] = [];
    const cur = () => open.at(-1)?.copy ?? body;
    const start = (from: Element) => {
      const copy = from.cloneNode(false) as Element, head = from.tagName === 'TABLE' ? from.querySelector(':scope > thead') : null;
      cur().append(copy);
      if (head) copy.append(head.cloneNode(true));
      open.push({ from, copy });
    };
    const page = () => {
      done.append(...out.children);
      const paper = el('paper', out), box = el('page-box', paper);
      body = el('page-body', box);
      const foot = el('foot', box);
      foot.innerHTML = sheet.querySelector('.foot')!.innerHTML;
      pages.push(foot);
    };
    const next = () => {
      const before = open, was = body;
      page();
      open = [];
      for (const o of before) start(o.from);
      // A heading never stays behind on its own.
      for (let k = before.length; k >= 0; k--) {
        const old = k ? before[k - 1].copy : was, now = k ? open[k - 1].copy : body;
        const moved: Element[] = [];
        while (isHeading(old.lastElementChild)) { const h = old.lastElementChild!; moved.unshift(h); h.remove(); }
        now.prepend(...moved);
        if (!isEmpty(old)) break;
        if (k) old.remove();
      }
      // Everything moved, so the page before is blank.
      if (!was.childElementCount) { was.closest('.paper')!.remove(); pages.splice(-2, 1); }
    };
    const fits = () => body.scrollHeight <= body.clientHeight;
    /** True when the page holds nothing but opened containers and headings. */
    const fresh = () => [...body.querySelectorAll('*')].every(n => isHeading(n) || n.closest('h1,h2,h3,h4,thead,.scenario-name,.lead') || isEmpty(n));

    const splitText = (node: Element) => {
      let words = node.textContent!.split(/(?<=\s)/);
      while (words.length) {
        const copy = node.cloneNode(false) as HTMLElement;
        cur().append(copy);
        let lo = 0, hi = words.length;
        while (lo < hi) { const mid = (lo + hi + 1) >> 1; copy.textContent = words.slice(0, mid).join(''); if (fits()) lo = mid; else hi = mid - 1; }
        // Leave no stub of a line or two at the foot of a page.
        if (lo < words.length && lo < 30 && !fresh1(copy)) { copy.remove(); next(); continue; }
        lo = Math.max(lo, 1);
        copy.textContent = words.slice(0, lo).join('');
        words = words.slice(lo);
        if (words.length) next();
      }
    };
    const fresh1 = (copy: Element) => { const p = copy.parentNode!, at = copy.nextSibling; copy.remove(); const f = fresh(); p.insertBefore(copy, at); return f; };

    const put = (node: Element): void => {
      const copy = node.cloneNode(true) as Element;
      cur().append(copy);
      if (fits()) return;
      copy.remove();
      if (!WHOLE.has(node.tagName) && node.childElementCount) {
        start(node);
        for (const child of node.children) if (child.tagName !== 'THEAD') put(child);
        const { copy: last } = open.pop()!;
        if (isEmpty(last)) last.remove();
      } else if (node.tagName === 'P' && !node.childElementCount && node.textContent!.length > 400) splitText(node);
      else if (!fresh()) { next(); put(node); } else cur().append(copy);
    };
    page();
    for (const child of sheet.children) if (!child.classList.contains('foot')) put(child);
  }
  out.prepend(done);
  pages.forEach((f, i) => { const n = doc.createElement('span'); n.textContent = `Page ${i + 1} of ${pages.length}`; f.append(n); });
  return pages.length;
}
