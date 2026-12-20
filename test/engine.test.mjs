// Tests for the offline engine (picoc) and the source adaptation around it.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import PICOC from '../engine/picocSource.js';
import GLUE from '../engine/glueSource.js';
import { adaptForPicoc, fixErrorLines, looksLikeError } from '../engine/preludes.js';

// Runs the engine the same way the hidden page's worker does (browser-like globals).
function runProgram(source, inputs = []) {
  const a = adaptForPicoc(source);
  const ctx = { console, setTimeout, clearTimeout, TextDecoder, TextEncoder, unescape, escape, WebAssembly, atob, btoa, URL, performance };
  ctx.self = ctx; ctx.window = ctx;
  ctx.document = { currentScript: { src: '' }, title: '' };
  ctx.location = { href: 'http://localhost/' };
  vm.createContext(ctx);
  vm.runInContext(PICOC, ctx);
  vm.runInContext(GLUE, ctx);
  return new Promise((resolve) => {
    ctx.__runPicoc({ code: a.code, inputs, gfx: a.gfx }, (r) => {
      resolve({ ...r, text: fixErrorLines(r.stdout, a.preLines), preLines: a.preLines });
    });
  });
}

const ASK = `#include <stdio.h>
int main() { int a, b; printf("Enter two: "); scanf("%d %d", &a, &b); printf("sum=%d\\n", a + b); return 0; }`;

test('stops and asks for input when none is available', async () => {
  const r = await runProgram(ASK, []);
  assert.equal(r.needInput, true);
  assert.equal(r.text, 'Enter two: ');
});

test('echoes typed input like a terminal and finishes', async () => {
  const r = await runProgram(ASK, ['3 4']);
  assert.equal(r.needInput, false);
  assert.equal(r.text, 'Enter two: 3 4\nsum=7\n');
});

test('struct, enum, typedef and malloc work', async () => {
  const r = await runProgram(`#include <stdio.h>
#include <stdlib.h>
enum C { R, G, B };
struct P { int x; int y; };
typedef struct { int a; } T;
int main() { struct P p; T t; int *a = (int*)malloc(3 * sizeof(int)); enum C c = G;
  p.x = 3; p.y = 4; t.a = 5; a[0] = 1; a[1] = 2; a[2] = 3;
  printf("%d %d %d %d\\n", p.x * p.y, t.a, a[0] + a[1] + a[2], c); free(a); return 0; }`);
  assert.equal(r.text, '12 5 6 1\n');
});

test('round() and other missing math functions are provided', async () => {
  const r = await runProgram(`#include <stdio.h>
#include <math.h>
int main() { printf("%d %d %.1f\\n", (int)round(2.5), (int)round(-2.5), fmax(1.5, 2.5)); return 0; }`);
  assert.equal(r.text, '3 -3 2.5\n');
});

test('error line numbers point at the user\'s own code', async () => {
  const r = await runProgram(`#include <stdio.h>

int main() {
    int x = ;
    return 0;
}`);
  assert.ok(looksLikeError(r.text.replace(/main\.c:/g, 'file.c:')));
  assert.match(r.text, /main\.c:4:\d+ expression expected/);
});

test('graphics.h calls become drawing commands', async () => {
  const r = await runProgram(`#include <graphics.h>
int main() { int gd = DETECT, gm; initgraph(&gd, &gm, ""); setcolor(RED); circle(100, 100, 50); outtextxy(10, 10, "Hi"); return 0; }`);
  assert.match(r.text, /\u0003G init 640 480\n/);
  assert.match(r.text, /\u0003G arc 100 100 0 360 50 50 4 1 0\n/);
  assert.match(r.text, /\u0003G text 10 10 4 1 0 2 0 4869\n/);
});

test('getchar() does not block once the graphics window is open', async () => {
  const r = await runProgram(`#include <stdio.h>
#include <graphics.h>
int main() { int gd = DETECT, gm; initgraph(&gd, &gm, ""); getchar(); getchar(); closegraph(); return 0; }`);
  assert.equal(r.needInput, false);
});

test('kbhit() animation loops end by themselves and record delays', async () => {
  const r = await runProgram(`#include <graphics.h>
#include <conio.h>
void main() { int gd = DETECT, gm, x = 10; initgraph(&gd, &gm, ""); while (!kbhit()) { cleardevice(); circle(x, 50, 5); x++; delay(10); } }`);
  assert.equal(r.needInput, false);
  assert.equal((r.text.match(/\u0003G delay 10\n/g) || []).length, 400);
});

test('clrscr() emits the clear-screen marker', async () => {
  const r = await runProgram(`#include <stdio.h>
#include <conio.h>
int main() { clrscr(); printf("hi\\n"); return 0; }`);
  assert.equal(r.text, '\u0002CLS\u0002hi\n');
});

test('adaptForPicoc strips DOS headers and reports prelude size', () => {
  const a = adaptForPicoc('#include <stdio.h>\n#include <conio.h>\nint main(){return 0;}\n');
  assert.ok(!/conio\.h/.test(a.code.split('int main')[0].slice(-60)));
  assert.ok(a.preLines > 2);
  assert.equal(a.gfx, false);
  assert.equal(adaptForPicoc('#include <graphics.h>\nint main(){return 0;}').gfx, true);
});
