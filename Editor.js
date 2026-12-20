import React, { useMemo, useRef, useState, forwardRef, useImperativeHandle } from 'react';
import { View, Text, TextInput, ScrollView, Platform, StyleSheet } from 'react-native';
import { tokenize, COLORS } from './highlight';

export const MONO = Platform.select({
  web: "Consolas, 'Cascadia Mono', 'Courier New', monospace",
  ios: 'Menlo',
  default: 'monospace',
});
const FONT = 14;
const LH = 21;
const PAD = 8;
const TAB = 4;
const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'", '`': '`' };
const CLOSERS = ')]}"\'`';

const lineStartOf = (t, i) => t.lastIndexOf('\n', i - 1) + 1;

const Editor = forwardRef(function Editor({ value, onChange, onRun, onSave, onCursor, onFocusChange, minHeight = 300 }, ref) {
  const selRef = useRef({ start: 0, end: 0 });
  const inputRef = useRef(null);
  // On web the real caret is available right when the input event fires.
  const liveCaret = () => {
    const el = inputRef.current;
    return Platform.OS === 'web' && el && typeof el.selectionStart === 'number' ? el.selectionStart : null;
  };
  const [forceSel, setForceSel] = useState(null);
  const [curLine, setCurLine] = useState(0);

  const tokens = useMemo(() => tokenize(value), [value]);
  const lines = value.split('\n');
  const maxCols = lines.reduce((a, l) => Math.max(a, l.length), 40);
  const width = Math.ceil(maxCols * FONT * 0.62) + 80;
  const height = Math.max((lines.length + 2) * LH + PAD * 2, minHeight);

  const apply = (text, start, end = start) => {
    onChange(text);
    selRef.current = { start, end };
    setForceSel({ start, end });
    setTimeout(() => setForceSel(null), 80);
  };

  // Lets the on-screen key bar (phones) insert text at the caret.
  useImperativeHandle(ref, () => ({
    insert(text, back = 0) {
      const { start, end } = selRef.current;
      apply(value.slice(0, start) + text + value.slice(end), start + text.length - back);
      if (inputRef.current && inputRef.current.focus) inputRef.current.focus();
    },
  }), [value, onChange]);

  const onChangeText = (t) => {
    const old = value;

    // ---- one character typed ----
    if (t.length === old.length + 1) {
      const lc = liveCaret();
      let i = lc !== null ? lc - 1 : selRef.current.start;
      if (!(i >= 0 && t.slice(0, i) === old.slice(0, i) && t.slice(i + 1) === old.slice(i))) {
        i = 0;
        while (i < old.length && old[i] === t[i]) i++;
      }
      const ch = t[i];
      const next = old[i];
      const prev = old[i - 1];

      if (ch === '\n') {
        const before = old.slice(0, i);
        const after = old.slice(i);
        const cur = before.slice(lineStartOf(before, before.length));
        const indent = cur.match(/^[ \t]*/)[0];
        const opens = before.trimEnd().endsWith('{') && cur.trim().length > 0;
        const extra = opens ? ' '.repeat(TAB) : '';
        if (opens && after.startsWith('}')) {
          const text = before + '\n' + indent + extra + '\n' + indent + after;
          return apply(text, i + 1 + indent.length + extra.length);
        }
        return apply(before + '\n' + indent + extra + after, i + 1 + indent.length + extra.length);
      }

      // typing a closer that is already there -> just step over it
      if (CLOSERS.includes(ch) && next === ch) return apply(old, i + 1);

      // typing "}" on a blank indented line -> dedent one level
      if (ch === '}') {
        const pre = old.slice(lineStartOf(old, i), i);
        if (pre.length >= TAB && /^ +$/.test(pre)) {
          const drop = Math.min(TAB, pre.length);
          return apply(old.slice(0, i - drop) + '}' + old.slice(i), i - drop + 1);
        }
      }

      // typing an opener -> insert the matching closer
      if (PAIRS[ch]) {
        const isQuote = ch === '"' || ch === "'";
        const okNext = next === undefined || /[\s)\]};,.:]/.test(next);
        const okPrev = !isQuote || !prev || !/[\w"'\\]/.test(prev);
        if (okNext && okPrev) {
          return apply(old.slice(0, i) + ch + PAIRS[ch] + old.slice(i), i + 1);
        }
      }
    }

    // ---- one character deleted ----
    if (t.length === old.length - 1) {
      // Backspace removes the char before the caret; use that when it matches.
      const lc = liveCaret();
      let i = lc !== null ? lc : selRef.current.start - 1;
      if (!(i >= 0 && old.slice(0, i) === t.slice(0, i) && old.slice(i + 1) === t.slice(i))) {
        i = 0;
        while (i < t.length && old[i] === t[i]) i++;
      }
      const gone = old[i];
      // deleting "(" of an empty "()" pair removes both
      if (PAIRS[gone] && old[i + 1] === PAIRS[gone]) {
        return apply(old.slice(0, i) + old.slice(i + 2), i);
      }
    }

    onChange(t);
  };

  const onKeyPress = (e) => {
    if (Platform.OS !== 'web') return;
    const ev = e.nativeEvent;
    const { start, end } = selRef.current;
    const key = ev.key;
    const mod = ev.ctrlKey || ev.metaKey || ev.altKey;

    if (mod && (key === 's' || key === 'S') && onSave) { e.preventDefault(); onSave(); return; }
    if ((mod && key === 'Enter') || key === 'F5') { e.preventDefault(); onRun && onRun(); return; }
    if (mod) return;

    if (key === 'Tab') {
      e.preventDefault();
      const multi = value.slice(start, end).includes('\n');
      if (ev.shiftKey || multi) {
        // indent / outdent every selected line
        const a = lineStartOf(value, start);
        const block = value.slice(a, end);
        const next = block
          .split('\n')
          .map((l) => (ev.shiftKey ? l.replace(new RegExp('^( {1,' + TAB + '}|\\t)'), '') : ' '.repeat(TAB) + l))
          .join('\n');
        return apply(value.slice(0, a) + next + value.slice(end), a, a + next.length);
      }
      const col = start - lineStartOf(value, start);
      const sp = ' '.repeat(TAB - (col % TAB));
      return apply(value.slice(0, start) + sp + value.slice(end), start + sp.length);
    }

  };

  const onSelectionChange = (e) => {
    const s = e.nativeEvent.selection;
    selRef.current = s;
    const before = value.slice(0, s.start);
    const line = before.split('\n').length - 1;
    setCurLine(line);
    onCursor && onCursor(line + 1, s.start - lineStartOf(value, s.start) + 1);
  };

  const gutterW = Math.max(String(lines.length).length, 2) * 9 + 30;

  return (
    <View style={s.scroll}>
      <View style={{ flexDirection: 'row', minHeight: height }}>
        <View style={[s.gutter, { width: gutterW }]}>
          {lines.map((_, i) => (
            <Text key={i} allowFontScaling={false} style={[s.ln, i === curLine && s.lnActive]}>{i + 1}</Text>
          ))}
        </View>
        <ScrollView horizontal nestedScrollEnabled style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
          <View style={{ width, height }}>
            <View style={[s.curLine, { top: PAD + curLine * LH }]} pointerEvents="none" />
            <Text style={s.code} allowFontScaling={false} pointerEvents="none" selectable={false}>
              {tokens.map(([t, c], i) => (
                <Text key={i} style={{ color: c }}>{t}</Text>
              ))}
              {'\n'}
            </Text>
            <TextInput
              ref={inputRef}
              style={[s.code, s.input, { height: height - PAD }]}
              value={value}
              onChangeText={onChangeText}
              onKeyPress={onKeyPress}
              onSelectionChange={onSelectionChange}
              onFocus={() => onFocusChange && onFocusChange(true)}
              onBlur={() => onFocusChange && onFocusChange(false)}
              selection={forceSel || undefined}
              multiline
              allowFontScaling={false}
              scrollEnabled={false}
              autoCapitalize="none"
              autoCorrect={false}
              spellCheck={false}
              autoComplete="off"
              textAlignVertical="top"
              underlineColorAndroid="transparent"
              selectionColor="#264f78"
              cursorColor="#aeafad"
            />
          </View>
        </ScrollView>
      </View>
    </View>
  );
});

export default Editor;

const web = Platform.OS === 'web';
const s = StyleSheet.create({
  scroll: { backgroundColor: '#1e1e1e' },
  gutter: { paddingTop: PAD, alignItems: 'flex-end', paddingRight: 14, backgroundColor: '#1e1e1e' },
  ln: { fontFamily: MONO, fontSize: FONT, lineHeight: LH, color: '#858585' },
  lnActive: { color: '#c6c6c6' },
  curLine: { position: 'absolute', left: 0, right: 0, height: LH, borderWidth: 1, borderColor: '#282828' },
  code: {
    position: 'absolute', left: 0, top: PAD, right: 0,
    fontFamily: MONO, fontSize: FONT, lineHeight: LH, color: COLORS.plain,
    padding: 0, margin: 0,
    ...(Platform.OS === 'android' ? { includeFontPadding: false } : {}),
  },
  input: {
    // Android draws the real text in black when the colour is fully transparent, so use ~1% alpha there.
    color: web ? 'transparent' : 'rgba(0,0,0,0.01)', backgroundColor: 'transparent', borderWidth: 0,
    ...(web ? { outlineStyle: 'none', caretColor: '#aeafad', resize: 'none', overflow: 'hidden', whiteSpace: 'pre' } : { includeFontPadding: false }),
  },
});
