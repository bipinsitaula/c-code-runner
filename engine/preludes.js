// Source adaptation for the offline engine (picoc). picoc is a small C interpreter, so the
// stand-ins for conio.h / graphics.h are written in the simple C subset it understands.

export const HEADER_INCLUDE = /^[ \t]*#[ \t]*include[ \t]*[<"](conio|graphics|winbgim|dos)\.h[>"][^\n]*$/gm;

const BASE = String.raw`#include <stdio.h>
setbuf(stdout, NULL);
`;

const COLORS = String.raw`#define BLACK 0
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

const CONIO = String.raw`void clrscr() { putchar(2); printf("CLS"); putchar(2); }
int getch() { return getchar(); }
int getche() { return getchar(); }
void gotoxy(int x, int y) { }
void textcolor(int c) { }
void textbackground(int c) { }
int putch(int c) { return putchar(c); }
void cputs(char *s) { printf("%s", s); }
#define cprintf printf
#define cscanf scanf
`;

const CONIO_PLAIN = String.raw`void delay(int ms) { }
int kbhit() { return 0; }
`;

const GFX = String.raw`#include <string.h>
#include <stdlib.h>
#define DETECT 0
#define CGA 0
#define EGA 1
#define VGA 2
#define VGALO 0
#define VGAMED 1
#define VGAHI 2
#define grOk 0
#define EMPTY_FILL 0
#define SOLID_FILL 1
#define LINE_FILL 2
#define LTSLASH_FILL 3
#define SLASH_FILL 4
#define BKSLASH_FILL 5
#define LTBKSLASH_FILL 6
#define HATCH_FILL 7
#define XHATCH_FILL 8
#define INTERLEAVE_FILL 9
#define WIDE_DOT_FILL 10
#define CLOSE_DOT_FILL 11
#define USER_FILL 12
#define SOLID_LINE 0
#define DOTTED_LINE 1
#define CENTER_LINE 2
#define DASHED_LINE 3
#define USERBIT_LINE 4
#define NORM_WIDTH 1
#define THICK_WIDTH 3
#define DEFAULT_FONT 0
#define TRIPLEX_FONT 1
#define SMALL_FONT 2
#define SANS_SERIF_FONT 3
#define GOTHIC_FONT 4
#define HORIZ_DIR 0
#define VERT_DIR 1
#define LEFT_TEXT 0
#define CENTER_TEXT 1
#define RIGHT_TEXT 2
#define BOTTOM_TEXT 0
#define TOP_TEXT 2
#define COPY_PUT 0
#define XOR_PUT 1
int ci_gc = 15; int ci_gbk = 0; int ci_gx = 0; int ci_gy = 0; int ci_gfp = 1; int ci_gfc = 15;
int ci_gw = 1; int ci_gls = 0; int ci_gW = 640; int ci_gH = 480; int ci_gsz = 1; int ci_gdir = 0;
int ci_gjh = 0; int ci_gjv = 2; int ci_gframes = 0;
void ci_gs() { putchar(3); printf("G "); }
int ci_gfill() { if (ci_gfp == 0) return ci_gbk; return ci_gfc; }
void ci_gtext(int x, int y, char *s) {
  int i;
  ci_gs(); printf("text %d %d %d %d %d %d %d ", x, y, ci_gc, ci_gsz, ci_gjh, ci_gjv, ci_gdir);
  for (i = 0; s[i]; i++) printf("%02x", s[i] & 255);
  printf("\n");
}
void ci_gpoly(int closed, int fc, int n, int *p) {
  int i;
  ci_gs(); printf("poly %d %d %d %d %d %d", closed, fc, ci_gc, ci_gw, ci_gls, n);
  for (i = 0; i < n; i++) printf(" %d %d", p[2 * i], p[2 * i + 1]);
  printf("\n");
}
void initgraph(int *gd, int *gm, char *path) { ci_gW = 640; ci_gH = 480; ci_gs(); printf("init %d %d\n", ci_gW, ci_gH); }
void initwindow(int w, int h) { ci_gW = w; ci_gH = h; ci_gs(); printf("init %d %d\n", w, h); }
void closegraph() { }
void restorecrtmode() { }
void detectgraph(int *d, int *m) { *d = VGA; *m = VGAHI; }
int graphresult() { return 0; }
char *grapherrormsg(int e) { return "No error"; }
void cleardevice() { ci_gs(); printf("clear\n"); ci_gx = 0; ci_gy = 0; }
void setcolor(int c) { ci_gc = c; }
int getcolor() { return ci_gc; }
void setbkcolor(int c) { ci_gbk = c; ci_gs(); printf("bk %d\n", c); }
int getbkcolor() { return ci_gbk; }
int getmaxx() { return ci_gW - 1; }
int getmaxy() { return ci_gH - 1; }
int getmaxcolor() { return 15; }
int getx() { return ci_gx; }
int gety() { return ci_gy; }
void moveto(int x, int y) { ci_gx = x; ci_gy = y; }
void moverel(int dx, int dy) { ci_gx += dx; ci_gy += dy; }
void setwritemode(int m) { }
void setlinestyle(int s, unsigned p, int t) { ci_gls = s; ci_gw = t; if (t < 1) ci_gw = 1; }
void setfillstyle(int p, int c) { ci_gfp = p; ci_gfc = c; }
void settextstyle(int f, int d, int s) { ci_gdir = d; ci_gsz = s; if (s < 1) ci_gsz = 1; }
void settextjustify(int h, int v) { ci_gjh = h; ci_gjv = v; }
void line(int x1, int y1, int x2, int y2) { ci_gs(); printf("line %d %d %d %d %d %d %d\n", x1, y1, x2, y2, ci_gc, ci_gw, ci_gls); }
void lineto(int x, int y) { line(ci_gx, ci_gy, x, y); ci_gx = x; ci_gy = y; }
void linerel(int dx, int dy) { lineto(ci_gx + dx, ci_gy + dy); }
void rectangle(int l, int t, int r, int b) { ci_gs(); printf("rect %d %d %d %d %d %d %d\n", l, t, r, b, ci_gc, ci_gw, ci_gls); }
void bar(int l, int t, int r, int b) { ci_gs(); printf("bar %d %d %d %d %d\n", l, t, r, b, ci_gfill()); }
void bar3d(int l, int t, int r, int b, int d, int top) {
  bar(l, t, r, b); rectangle(l, t, r, b);
  if (d > 0) {
    line(r, t, r + d, t - d); line(r + d, t - d, r + d, b - d); line(r + d, b - d, r, b);
    if (top) { line(l, t, l + d, t - d); line(l + d, t - d, r + d, t - d); }
  }
}
void circle(int x, int y, int r) { ci_gs(); printf("arc %d %d 0 360 %d %d %d %d %d\n", x, y, r, r, ci_gc, ci_gw, ci_gls); }
void arc(int x, int y, int s, int e, int r) { ci_gs(); printf("arc %d %d %d %d %d %d %d %d %d\n", x, y, s, e, r, r, ci_gc, ci_gw, ci_gls); }
void ellipse(int x, int y, int s, int e, int xr, int yr) { ci_gs(); printf("arc %d %d %d %d %d %d %d %d %d\n", x, y, s, e, xr, yr, ci_gc, ci_gw, ci_gls); }
void fillellipse(int x, int y, int xr, int yr) { ci_gs(); printf("fell %d %d %d %d %d %d %d %d\n", x, y, xr, yr, ci_gfill(), ci_gc, ci_gw, ci_gls); }
void pieslice(int x, int y, int s, int e, int r) { ci_gs(); printf("pie %d %d %d %d %d %d %d %d %d %d\n", x, y, s, e, r, r, ci_gfill(), ci_gc, ci_gw, ci_gls); }
void sector(int x, int y, int s, int e, int xr, int yr) { ci_gs(); printf("pie %d %d %d %d %d %d %d %d %d %d\n", x, y, s, e, xr, yr, ci_gfill(), ci_gc, ci_gw, ci_gls); }
void putpixel(int x, int y, int c) { ci_gs(); printf("pix %d %d %d\n", x, y, c); }
unsigned getpixel(int x, int y) { return 0; }
void floodfill(int x, int y, int border) { ci_gs(); printf("flood %d %d %d %d\n", x, y, border, ci_gfill()); }
void drawpoly(int n, int *p) { ci_gpoly(0, -1, n, p); }
void fillpoly(int n, int *p) { ci_gpoly(1, ci_gfill(), n, p); }
int textwidth(char *s) { return strlen(s) * 8 * ci_gsz; }
int textheight(char *s) { return 8 * ci_gsz; }
void outtextxy(int x, int y, char *s) { ci_gtext(x, y, s); }
void outtext(char *s) { ci_gtext(ci_gx, ci_gy, s); if (!ci_gdir) ci_gx += textwidth(s); }
void delay(int ms) { ci_gs(); printf("delay %d\n", ms); ci_gframes++; if (ci_gframes > 800) exit(0); }
int kbhit() { return ci_gframes >= 400; }
`;

// math.h helpers picoc lacks (only added when the program uses them and doesn't define them).
const MATH_HELPERS = {
  round: 'double round(double x) { if (x >= 0) return floor(x + 0.5); return ceil(x - 0.5); }',
  trunc: 'double trunc(double x) { if (x >= 0) return floor(x); return ceil(x); }',
  fmax: 'double fmax(double a, double b) { if (a > b) return a; return b; }',
  fmin: 'double fmin(double a, double b) { if (a < b) return a; return b; }',
  log2: 'double log2(double x) { return log(x) / log(2.0); }',
  cbrt: 'double cbrt(double x) { if (x < 0) return -pow(-x, 1.0 / 3.0); return pow(x, 1.0 / 3.0); }',
  hypot: 'double hypot(double a, double b) { return sqrt(a * a + b * b); }',
};

const count = (s) => s.split('\n').length - 1;

// Returns { code, preLines, gfx } - preLines is how many prelude lines precede the user's code
// (used to correct line numbers in error messages).
export function adaptForPicoc(source) {
  const gfx = /#[ \t]*include[ \t]*[<"](graphics|winbgim)\.h[>"]/.test(source);
  const conio = gfx || /#[ \t]*include[ \t]*[<"](conio|dos)\.h[>"]/.test(source);

  let pre = BASE;
  let mathUsed = false;
  let helpers = '';
  for (const name of Object.keys(MATH_HELPERS)) {
    const used = new RegExp('\\b' + name + '\\s*\\(').test(source);
    const defined = new RegExp('\\b(double|float|int)\\s+' + name + '\\s*\\(').test(source);
    if (used && !defined) { helpers += MATH_HELPERS[name] + '\n'; mathUsed = true; }
  }
  if (mathUsed) pre += '#include <math.h>\n' + helpers;
  if (conio) pre += COLORS + CONIO + (gfx ? '' : CONIO_PLAIN);
  if (gfx) pre += GFX;

  const body = conio ? source.replace(HEADER_INCLUDE, '') : source;
  return { code: pre + body, preLines: count(pre), gfx };
}

// picoc reports "file.c:LINE:COL message"; shift LINE back to the user's own numbering.
export function fixErrorLines(text, preLines) {
  return text.replace(/file\.c:(\d+):(\d+)/g, (_, l, c) => 'main.c:' + Math.max(1, Number(l) - preLines) + ':' + c);
}

export const looksLikeError = (text) => /file\.c:\d+:\d+ /.test(text);
