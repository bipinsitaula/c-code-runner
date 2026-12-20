// Small C tokenizer for VS Code "Dark+" style syntax colors.
export const COLORS = {
  kw: '#569cd6', ctl: '#c586c0', type: '#4ec9b0', str: '#ce9178', com: '#6a9955',
  num: '#b5cea8', fn: '#dcdcaa', pre: '#c586c0', id: '#9cdcfe', plain: '#d4d4d4',
};
const CTL = new Set('if else for while do switch case default break continue return goto'.split(' '));
const KW = new Set(
  ('int char float double void long short signed unsigned struct union enum typedef static const extern ' +
   'volatile register sizeof inline auto restrict NULL EOF true false _Bool').split(' ')
);
const TYPES = new Set(
  ('FILE size_t ssize_t bool int8_t int16_t int32_t int64_t uint8_t uint16_t uint32_t uint64_t ' +
   'intptr_t uintptr_t ptrdiff_t time_t va_list').split(' ')
);

const RE = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|(^[ \t]*#[ \t]*[A-Za-z_]+)|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(0[xX][0-9a-fA-F]+[uUlL]*|\d+\.?\d*(?:[eE][+-]?\d+)?[fFuUlL]*)|([A-Za-z_]\w*)|([\s\S])/gm;
const HEADER = /[ \t]*<[^>\n]*>/y;

export function tokenize(code) {
  const out = [];
  const push = (text, color) => {
    const last = out[out.length - 1];
    if (last && last[1] === color) last[0] += text;
    else out.push([text, color]);
  };
  RE.lastIndex = 0;
  let m;
  while ((m = RE.exec(code)) !== null) {
    if (m[1] !== undefined) push(m[1], COLORS.com);
    else if (m[2] !== undefined) {
      push(m[2], COLORS.pre);
      if (/include/.test(m[2])) {
        HEADER.lastIndex = RE.lastIndex;
        const h = HEADER.exec(code);
        if (h) { push(h[0], COLORS.str); RE.lastIndex = HEADER.lastIndex; }
      }
    } else if (m[3] !== undefined) push(m[3], COLORS.str);
    else if (m[4] !== undefined) push(m[4], COLORS.num);
    else if (m[5] !== undefined) {
      const w = m[5];
      if (CTL.has(w)) push(w, COLORS.ctl);
      else if (KW.has(w)) push(w, COLORS.kw);
      else if (TYPES.has(w)) push(w, COLORS.type);
      else if (/^\s*\(/.test(code.slice(RE.lastIndex, RE.lastIndex + 40))) push(w, COLORS.fn);
      else push(w, COLORS.id);
    } else push(m[6], COLORS.plain);
    if (m[0].length === 0) RE.lastIndex++;
  }
  return out;
}
