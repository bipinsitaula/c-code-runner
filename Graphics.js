import React, { useMemo, useState, useEffect } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import Svg, { Rect, Line, Ellipse, Path, Polygon, Text as SvgText } from 'react-native-svg';

// EGA/VGA 16-colour BGI palette
const PAL = ['#000000', '#0000aa', '#00aa00', '#00aaaa', '#aa0000', '#aa00aa', '#aa5500', '#aaaaaa',
  '#555555', '#5555ff', '#55ff55', '#55ffff', '#ff5555', '#ff55ff', '#ffff55', '#ffffff'];
const col = (n) => PAL[((n % 16) + 16) % 16];
const DASH = [undefined, '2,3', '8,3,2,3', '6,4'];
const rad = (d) => (d * Math.PI) / 180;
const pt = (cx, cy, rx, ry, deg) => [cx + rx * Math.cos(rad(deg)), cy - ry * Math.sin(rad(deg))];

function pointInPoly(x, y, p) {
  let inside = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const xi = p[i], yi = p[i + 1], xj = p[j], yj = p[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Turn the command list printed by the C program into drawable shapes.
export function buildFrames(cmds) {
  let W = 640, H = 480, bk = 0;
  let shapes = [];
  const frames = [];
  const snap = (wait) => frames.push({ W, H, bk, arr: shapes, len: shapes.length, wait });
  for (const raw of cmds) {
    const parts = raw.split(' ');
    const op = parts[0];
    const n = parts.slice(1).map(Number);
    switch (op) {
      case 'delay': snap(n[0]); break;
      case 'init': W = n[0]; H = n[1]; shapes = []; break;
      case 'clear': shapes = []; break;
      case 'bk': bk = n[0]; break;
      case 'line': shapes.push({ t: 'line', x1: n[0], y1: n[1], x2: n[2], y2: n[3], c: n[4], w: n[5], ls: n[6] }); break;
      case 'rect': shapes.push({ t: 'rect', x1: Math.min(n[0], n[2]), y1: Math.min(n[1], n[3]), x2: Math.max(n[0], n[2]), y2: Math.max(n[1], n[3]), c: n[4], w: n[5], ls: n[6] }); break;
      case 'bar': shapes.push({ t: 'rect', x1: Math.min(n[0], n[2]), y1: Math.min(n[1], n[3]), x2: Math.max(n[0], n[2]), y2: Math.max(n[1], n[3]), fill: n[4] }); break;
      case 'arc': {
        const [x, y, s, e, rx, ry, c, w, ls] = n;
        shapes.push({ t: 'arc', x, y, s, e, rx, ry, c, w, ls });
        break;
      }
      case 'fell': {
        const [x, y, rx, ry, fill, c, w, ls] = n;
        shapes.push({ t: 'ell', x, y, rx, ry, fill, c, w, ls });
        break;
      }
      case 'pie': {
        const [x, y, s, e, rx, ry, fill, c, w, ls] = n;
        shapes.push({ t: 'pie', x, y, s, e, rx, ry, fill, c, w, ls });
        break;
      }
      case 'pix': shapes.push({ t: 'pix', x: n[0], y: n[1], c: n[2] }); break;
      case 'poly': {
        const [closed, fill, c, w, ls, cnt] = n;
        shapes.push({ t: 'poly', closed, fill, c, w, ls, pts: n.slice(6, 6 + cnt * 2) });
        break;
      }
      case 'text': {
        const hex = parts[8] || '';
        let str = '';
        for (let i = 0; i + 1 < hex.length; i += 2) str += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
        const [x, y, c, size, jh, jv, dir] = n;
        shapes.push({ t: 'text', x, y, c, size, jh, jv, dir, str });
        break;
      }
      case 'flood': {
        const [x, y, border, fill] = n;
        // Approximation: fill the last closed shape that contains the point.
        for (let i = shapes.length - 1; i >= 0; i--) {
          const s = shapes[i];
          if (s.t === 'rect' && x >= s.x1 && x <= s.x2 && y >= s.y1 && y <= s.y2 && s.c !== undefined) {
            shapes.push({ t: 'rect', x1: s.x1 + 1, y1: s.y1 + 1, x2: s.x2 - 1, y2: s.y2 - 1, fill }); break;
          }
          const full = (s.t === 'arc' && Math.abs(s.e - s.s) >= 360) || s.t === 'ell' || s.t === 'pie';
          if (full && s.rx > 0 && s.ry > 0 && ((x - s.x) / s.rx) ** 2 + ((y - s.y) / s.ry) ** 2 <= 1) {
            shapes.push({ t: 'ell', x: s.x, y: s.y, rx: Math.max(0, s.rx - 1), ry: Math.max(0, s.ry - 1), fill, w: 0 }); break;
          }
          if (s.t === 'poly' && s.pts.length >= 6 && pointInPoly(x, y, s.pts)) {
            shapes.push({ t: 'poly', closed: 1, fill, w: 0, pts: s.pts }); break;
          }
        }
        break;
      }
      default: break;
    }
  }
  snap(0);
  return frames;
}

function arcPath(x, y, s, e, rx, ry, pie) {
  let delta = (((e - s) % 360) + 360) % 360;
  if (delta === 0) delta = 360;
  const [x1, y1] = pt(x, y, rx, ry, s);
  const [x2, y2] = pt(x, y, rx, ry, s + delta);
  const large = delta > 180 ? 1 : 0;
  const head = pie ? `M ${x} ${y} L ${x1} ${y1}` : `M ${x1} ${y1}`;
  return `${head} A ${rx} ${ry} 0 ${large} 0 ${x2} ${y2}${pie ? ' Z' : ''}`;
}

function Shape({ s }) {
  const stroke = s.c !== undefined ? col(s.c) : 'none';
  const sw = s.w === 0 ? 0 : s.w || 1;
  const common = { stroke, strokeWidth: sw, strokeDasharray: DASH[s.ls || 0] };
  const fill = s.fill !== undefined && s.fill >= 0 ? col(s.fill) : 'none';
  switch (s.t) {
    case 'line': return <Line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} {...common} />;
    case 'rect': return <Rect x={s.x1} y={s.y1} width={Math.max(0, s.x2 - s.x1)} height={Math.max(0, s.y2 - s.y1)} fill={fill} {...(s.c !== undefined ? common : {})} />;
    case 'pix': return <Rect x={s.x} y={s.y} width={1} height={1} fill={col(s.c)} />;
    case 'ell': return <Ellipse cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} fill={fill} {...(s.c !== undefined ? common : {})} />;
    case 'arc':
      if (Math.abs(s.e - s.s) >= 360) return <Ellipse cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} fill="none" {...common} />;
      return <Path d={arcPath(s.x, s.y, s.s, s.e, s.rx, s.ry, false)} fill="none" {...common} />;
    case 'pie': {
      if (Math.abs(s.e - s.s) >= 360) return <Ellipse cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} fill={fill} {...common} />;
      return <Path d={arcPath(s.x, s.y, s.s, s.e, s.rx, s.ry, true)} fill={fill} {...common} />;
    }
    case 'poly': {
      const pts = s.pts.join(',');
      return s.closed
        ? <Polygon points={pts} fill={fill} {...(s.c !== undefined ? common : {})} />
        : <Polygon points={pts} fill="none" {...common} />;
    }
    case 'text': {
      const fs = 13.3 * s.size;
      const anchor = s.jh === 1 ? 'middle' : s.jh === 2 ? 'end' : 'start';
      const base = s.jv === 2 ? fs * 0.8 : s.jv === 1 ? fs * 0.35 : 0;
      const rot = s.dir === 1 ? `rotate(-90 ${s.x} ${s.y})` : undefined;
      return (
        <SvgText x={s.x} y={s.y + base} fill={col(s.c)} fontSize={fs} fontFamily="monospace" textAnchor={anchor} transform={rot}>
          {s.str}
        </SvgText>
      );
    }
    default: return null;
  }
}

export default function Graphics({ cmds }) {
  const frames = useMemo(() => buildFrames(cmds), [cmds]);
  const [idx, setIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const last = frames.length - 1;

  useEffect(() => { setIdx(0); setPlaying(frames.length > 1); }, [frames]);

  useEffect(() => {
    if (!playing) return undefined;
    if (idx >= last) { setPlaying(false); return undefined; }
    const wait = Math.min(Math.max(frames[idx].wait / speed, 8), 2000);
    const t = setTimeout(() => setIdx((i) => i + 1), wait);
    return () => clearTimeout(t);
  }, [playing, idx, frames, speed, last]);

  const f = frames[Math.min(idx, last)];
  const shapes = f.arr.slice(0, f.len);
  const replay = () => { setIdx(0); setPlaying(true); };
  const toggle = () => { if (idx >= last) replay(); else setPlaying((p) => !p); };

  return (
    <View style={{ padding: 10 }}>
      <Svg width="100%" style={{ aspectRatio: f.W / f.H, backgroundColor: col(f.bk), maxWidth: f.W }} viewBox={`0 0 ${f.W} ${f.H}`}>
        <Rect x={0} y={0} width={f.W} height={f.H} fill={col(f.bk)} />
        {shapes.map((s, i) => <Shape key={i} s={s} />)}
      </Svg>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
        {last > 0 && (
          <>
            <TouchableOpacity onPress={toggle} style={btn}><Text style={btnText}>{playing ? '⏸ Pause' : idx >= last ? '↻ Replay' : '▶ Play'}</Text></TouchableOpacity>
            <TouchableOpacity onPress={replay} style={btn}><Text style={btnText}>⏮ Restart</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => setSpeed((v) => (v >= 4 ? 0.5 : v * 2))} style={btn}><Text style={btnText}>{speed}x</Text></TouchableOpacity>
          </>
        )}
        <Text style={{ color: '#858585', fontSize: 11, marginLeft: 6 }}>
          {f.W}×{f.H}{last > 0 ? ` · frame ${Math.min(idx, last) + 1}/${last + 1}` : ` · ${shapes.length} shapes`}
        </Text>
      </View>
    </View>
  );
}

const btn = { backgroundColor: '#3a3d41', borderRadius: 3, paddingHorizontal: 10, paddingVertical: 5, marginRight: 8 };
const btnText = { color: '#ffffff', fontSize: 12 };
