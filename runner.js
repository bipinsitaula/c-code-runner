import { GFX_SHIM } from './gfxShim';
import { HEADER_INCLUDE, adaptForPicoc, fixErrorLines, looksLikeError } from './engine/preludes';
import { runOffline } from './engine/engineBridge';

// Sends C code to a Judge0 server, which compiles and runs it in a sandbox.
// Public instance is rate-limited; for production self-host Judge0 and change this URL.
export const JUDGE0_URL = 'https://ce.judge0.com';
const C_LANGUAGE_ID = 50; // C (GCC). Check GET /languages on your server for newer GCC ids.

const MARKER = '\u0001NEEDINPUT\u0001';
const CLS = '\u0002CLS\u0002';
const GFX_LINE = /\u0003G ([^\n]*)\n/g;

// conio.h is a DOS/Borland header GCC on Linux doesn't have, so we strip the
// include and provide stand-ins. getch/getche read a char from the terminal line.
const CONIO = `#include <string.h>
#ifndef CI_GFX
__attribute__((unused)) static int getch(void){return ci_rawgetch();}
__attribute__((unused)) static int getche(void){int c=ci_rawgetch();putchar(c);return c;}
__attribute__((unused)) static void delay(unsigned ms){(void)ms;}
__attribute__((unused)) static int kbhit(void){return 0;}
#endif
__attribute__((unused)) static void clrscr(void){printf("\\002CLS\\002");fflush(stdout);}
__attribute__((unused)) static void gotoxy(int x,int y){(void)x;(void)y;}
__attribute__((unused)) static void textcolor(int c){(void)c;}
__attribute__((unused)) static void textbackground(int c){(void)c;}
__attribute__((unused)) static int putch(int c){return putchar(c);}
__attribute__((unused)) static int cputs(const char*s){return fputs(s,stdout);}
#define cprintf printf
#define cscanf scanf
#define clreol() ((void)0)
#define BLACK 0
#define BLUE 1
#define GREEN 2
#define CYAN 3
#define RED 4
#define MAGENTA 5
#define BROWN 6
#define LIGHTGRAY 7
#define DARKGRAY 8
#define LIGHTBLUE 9
#define LIGHTGREEN 10
#define LIGHTCYAN 11
#define LIGHTRED 12
#define LIGHTMAGENTA 13
#define YELLOW 14
#define WHITE 15
`;

// Judge0 can't hold a live terminal, so input is emulated: we wrap stdin reads
// (scanf / getchar / fgets) so that when the program runs out of the input given
// so far it prints a marker and stops. The app then asks the user for a line and
// re-runs the program from the start with all inputs collected.
const PRELUDE = `#include <stdio.h>
#include <stdlib.h>
#include <stdarg.h>
static char*ci_buf;static long ci_len,ci_ech;
__attribute__((constructor)) static void ci_init(void){size_t cap=4096,n=0,r;ci_buf=malloc(cap);while((r=fread(ci_buf+n,1,cap-n,stdin))>0){n+=r;if(n==cap){cap*=2;ci_buf=realloc(ci_buf,cap);}}ci_len=(long)n;if(n>0){FILE*f=fmemopen(ci_buf,n,"r");if(f)stdin=f;}}
static void ci_echo(void){if(!ci_len)return;long pos=ftell(stdin);if(pos<=ci_ech)return;long e=pos-1;while(e<ci_len&&ci_buf[e]!='\\n')e++;long end=e<ci_len?e+1:ci_len;if(end>ci_ech){fwrite(ci_buf+ci_ech,1,end-ci_ech,stdout);ci_ech=end;}}
static void ci_need(void){fflush(stdout);fputs("\\x01NEEDINPUT\\x01",stderr);exit(0);}
__attribute__((unused)) static int ci_scanf(const char*f,...){va_list a;va_start(a,f);int r=vscanf(f,a);va_end(a);ci_echo();if(r==EOF||feof(stdin))ci_need();return r;}
__attribute__((unused)) static int ci_getchar(void){int c=getchar();ci_echo();if(c==EOF)ci_need();return c;}
__attribute__((unused)) static int ci_rawgetch(void){int c=getchar();if(c==EOF)ci_need();{long p=ftell(stdin);if(p>ci_ech)ci_ech=p;}return c;}
__attribute__((unused)) static char*ci_fgets(char*s,int n,FILE*fp){char*r=fgets(s,n,fp);if(fp==stdin)ci_echo();if(!r&&fp==stdin)ci_need();return r;}
#undef getchar
#define scanf ci_scanf
#define getchar ci_getchar
#define fgets ci_fgets
`;
const LINE1 = '#line 1\n';

async function runOnline(source, inputs = []) {
  const stdin = inputs.map((l) => l + '\n').join('');
  const usesGfx = /#[ \t]*include[ \t]*[<"](graphics|winbgim)\.h[>"]/.test(source);
  const usesConio = usesGfx || /#[ \t]*include[ \t]*[<"](conio|dos)\.h[>"]/.test(source);
  const body = usesConio ? source.replace(HEADER_INCLUDE, '') : source;
  const full =
    PRELUDE +
    (usesGfx ? '#define CI_GFX 1\n' : '') +
    (usesConio ? CONIO : '') +
    (usesGfx ? GFX_SHIM : '') +
    LINE1 +
    body;
  // Judge0 doesn't link libm by default, so math.h functions (round, sqrt, pow...) fail.
  // --no-as-needed makes -lm work even though it comes before the source file.
  const submit = (extra) => {
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), 20000) : null;
    return fetch(`${JUDGE0_URL}/submissions?base64_encoded=false&wait=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source_code: full, language_id: C_LANGUAGE_ID, stdin, ...extra }),
      signal: ctl ? ctl.signal : undefined,
    }).finally(() => timer && clearTimeout(timer));
  };
  let res = await submit({ compiler_options: '-Wl,--no-as-needed -lm' });
  if (res.status === 422 || res.status === 400) res = await submit({}); // server refuses compiler_options
  if (!res.ok) throw new Error(`Server error ${res.status}`);
  const d = await res.json();
  const rawErr = d.stderr || '';
  // Pull drawing commands (from graphics.h) out of stdout.
  const gfx = [];
  let rawOut = (d.stdout || '').replace(GFX_LINE, (_, c) => { gfx.push(c); return ''; });
  const waiting = rawErr.includes(MARKER);
  // `void main()` leaves the exit code undefined, so a non-zero exit there is not a real error.
  const voidMainExit = d.status?.id === 11 && /\bvoid\s+main\s*\(/.test(source) && !rawErr.trim();
  return {
    status: waiting ? 'Waiting for input' : voidMainExit ? 'Accepted' : d.status?.description ?? 'Unknown',
    ok: waiting || voidMainExit || d.status?.id === 3,
    waiting,
    stdout: rawOut.split(CLS).pop(),
    gfx,
    stderr: rawErr.split(MARKER).join(''),
    compileOutput: d.compile_output || '',
    message: voidMainExit ? '' : d.message || '',
    time: d.time,
    memory: d.memory,
    engine: 'online',
  };
}

// ---- Offline engine (picoc in a hidden WebView/iframe) -------------------------------------
async function runLocal(source, inputs = []) {
  const a = adaptForPicoc(source);
  const r = await runOffline({ code: a.code, inputs, gfx: a.gfx, timeoutMs: 10000 });
  if (r.error) throw new Error(`Offline engine error: ${r.error}`);
  const base = { gfx: [], stderr: '', message: '', compileOutput: '', time: null, memory: null, engine: 'offline', waiting: false };
  if (r.timeout) {
    return { ...base, status: 'Time Limit Exceeded', ok: false, stdout: '', message: 'The program ran for more than 10 seconds and was stopped.' };
  }

  let text = fixErrorLines(r.stdout || '', a.preLines);
  const gfx = [];
  text = text.replace(GFX_LINE, (_, c) => { gfx.push(c); return ''; }).split(CLS).pop();

  // picoc prints errors as: <source line> / <caret> / main.c:L:C message
  let compileOutput = '';
  if (looksLikeError(text.replace(/main\.c:/g, 'file.c:'))) {
    const lines = text.split('\n');
    let at = -1;
    for (let i = lines.length - 1; i >= 0; i--) { if (/^main\.c:\d+:\d+ /.test(lines[i])) { at = i; break; } }
    if (at >= 0) {
      const start = at >= 2 && /^\s*\^\s*$/.test(lines[at - 1]) ? at - 2 : at;
      compileOutput = lines.slice(start).join('\n').trim();
      text = lines.slice(0, start).join('\n');
    }
  }

  const waiting = !!r.needInput;
  let stopped = r.stopped || '';
  // picoc silently does nothing for a few constructs; say so instead of showing an empty terminal.
  if (!waiting && !compileOutput && !text.trim() && !gfx.length && !stopped) {
    if (/\bgoto\b/.test(source)) stopped = 'No output: the offline engine does not support goto. Use Online mode.';
    else if (/\(\s*\*\s*\w+\s*\)\s*\(/.test(source)) stopped = 'No output: the offline engine does not support function pointers. Use Online mode.';
  }
  const failed = !!compileOutput;
  return {
    ...base,
    status: waiting ? 'Waiting for input' : failed ? 'Error' : 'Accepted',
    ok: !failed,
    waiting,
    stdout: text,
    gfx,
    compileOutput,
    message: stopped,
    time: (r.ms / 1000).toFixed(3),
  };
}

// 'auto' = online (real GCC) and fall back to the built-in engine if it can't be reached,
// 'offline' = always use the built-in engine, 'online' = never use it.
let engineMode = 'auto';
export const setEngineMode = (m) => { engineMode = m; };
export const getEngineMode = () => engineMode;

export async function runC(source, inputs = []) {
  if (engineMode === 'offline') return runLocal(source, inputs);
  try {
    return await runOnline(source, inputs);
  } catch (e) {
    if (engineMode !== 'auto') throw e;
    const r = await runLocal(source, inputs);
    return { ...r, fellBack: true };
  }
}
