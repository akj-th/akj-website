// 옵시디언 문서를 웹에서 읽게 HTML 로 바꾼다.
// frontmatter·base 블록·주석은 빼고, 콜아웃·==강조==·[[위키 링크]]·체크박스를 옵시디언처럼 보이게 한다.
// 문서 안의 날 HTML 은 몇 개 서식 태그만 살리고 나머지는 글자로 보여 준다.
import { Marked } from "marked";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const CALLOUT: Record<string, string> = {
  info: "정보",
  note: "메모",
  abstract: "요약",
  tip: "팁",
  important: "중요",
  warning: "주의",
  danger: "위험",
  question: "질문",
  todo: "할 일",
};
const SAFE_TAG = /^<\/?(u|br|mark|sup|sub|b|i|em|strong|kbd)\s*\/?>$/i;

export interface Heading {
  id: string;
  text: string;
  depth: number;
}

export function renderObsidian(src: string, resolve: (name: string) => string | null) {
  let body = src.replace(/\r/g, "");
  const fm = /^---\n([\s\S]*?)\n---\n?/.exec(body);
  const props: [string, string][] = [];
  if (fm) {
    for (const line of fm[1].split("\n")) {
      const m = /^([\w가-힣-]+):\s*(.*)$/.exec(line);
      if (m && m[2]) props.push([m[1], m[2].replace(/^"(.*)"$/, "$1")]);
    }
    body = body.slice(fm[0].length);
  }
  body = body
    .replace(/```base[\s\S]*?```/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/%%[\s\S]*?%%/g, "")
    .replace(/^(>\s*)\[!(\w+)\][-+]?\s*(.*)$/gm, (_, q: string, type: string, title: string) => `${q}**${title || CALLOUT[type.toLowerCase()] || type}**`);

  const headings: Heading[] = [];
  const md = new Marked({ gfm: true, breaks: true });
  md.use({
    extensions: [
      {
        name: "highlight",
        level: "inline",
        start: (s: string) => s.indexOf("=="),
        tokenizer(s: string) {
          const r = /^==(?!=)([^\n]+?)==/.exec(s);
          if (r) return { type: "highlight", raw: r[0], tokens: this.lexer.inlineTokens(r[1]) };
        },
        renderer(t) {
          return `<mark>${this.parser.parseInline(t.tokens ?? [])}</mark>`;
        },
      },
      {
        name: "wikilink",
        level: "inline",
        start: (s: string) => s.indexOf("[["),
        tokenizer(s: string) {
          const r = /^!?\[\[([^\]|#]+)(#[^\]|]*)?(?:\|([^\]]+))?\]\]/.exec(s);
          if (r) return { type: "wikilink", raw: r[0], target: r[1].trim(), label: (r[3] ?? r[1]).trim() };
        },
        renderer(t) {
          const id = resolve(t.target);
          return id
            ? `<a href="#" data-doc="${id}" class="wikilink">${esc(t.label)}</a>`
            : `<span class="wikilink-missing" title="포털 문서에 없는 페이지">${esc(t.label)}</span>`;
        },
      },
    ],
    renderer: {
      html({ text }) {
        return SAFE_TAG.test(text.trim()) ? text : esc(text);
      },
      link({ href, tokens }) {
        const label = this.parser.parseInline(tokens);
        return /^https?:\/\//.test(href) ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${label}</a>` : `<span>${label}</span>`;
      },
      image({ text }) {
        return `<span class="md-missing">[이미지: ${esc(text)}]</span>`;
      },
      heading({ tokens, depth }) {
        const id = `h-${headings.length}`;
        const inner = this.parser.parseInline(tokens);
        headings.push({ id, text: inner.replace(/<[^>]+>/g, ""), depth });
        return `<h${depth} id="${id}">${inner}</h${depth}>\n`;
      },
    },
  });
  const html = md.parse(body, { async: false });
  return { html, headings, props };
}
