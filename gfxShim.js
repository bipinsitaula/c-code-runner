// Stand-in for Borland's graphics.h (BGI). The drawing calls don't draw anything on the
// server: they print one command per line (prefixed with \003G) to stdout, and the app
// replays those commands on an SVG canvas after the program finishes.
export const GFX_SHIM = String.raw`#include <string.h>
#define CIG __attribute__((unused)) static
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
static int ci_gc=15,ci_gbk=0,ci_gx=0,ci_gy=0,ci_gfp=1,ci_gfc=15,ci_gw=1,ci_gls=0,ci_gW=640,ci_gH=480,ci_gsz=1,ci_gdir=0,ci_gjh=0,ci_gjv=2;
#define CI_MAXF 400
#define CI_MAXC 15000
static int ci_gn=0,ci_gframes=0,ci_gspin=0,ci_ginited=0;
CIG void ci_gend(void){fflush(stdout);exit(0);}
CIG void ci_gcount(void){if(++ci_gn>CI_MAXC)ci_gend();}
CIG void ci_g(const char*f,...){ci_gcount();va_list a;va_start(a,f);printf("\003G ");vprintf(f,a);printf("\n");va_end(a);}
CIG int ci_gfill(void){return ci_gfp==0?ci_gbk:ci_gfc;}
CIG void ci_gtext(int x,int y,const char*s){ci_gcount();printf("\003G text %d %d %d %d %d %d %d ",x,y,ci_gc,ci_gsz,ci_gjh,ci_gjv,ci_gdir);for(;*s;s++)printf("%02x",(unsigned char)*s);printf("\n");}
CIG void ci_gpoly(int closed,int fc,int n,const int*p){int i;ci_gcount();printf("\003G poly %d %d %d %d %d %d",closed,fc,ci_gc,ci_gw,ci_gls,n);for(i=0;i<n;i++)printf(" %d %d",p[2*i],p[2*i+1]);printf("\n");}
CIG void initgraph(int*gd,int*gm,const char*path){ci_ginited=1;(void)gd;(void)gm;(void)path;ci_gW=640;ci_gH=480;ci_g("init %d %d",ci_gW,ci_gH);}
CIG void initwindow(int w,int h){ci_ginited=1;ci_gW=w;ci_gH=h;ci_g("init %d %d",w,h);}
CIG void closegraph(void){}
CIG void restorecrtmode(void){}
CIG void detectgraph(int*d,int*m){*d=VGA;*m=VGAHI;}
CIG int graphresult(void){return 0;}
CIG const char* grapherrormsg(int e){(void)e;return "No error";}
CIG void cleardevice(void){ci_g("clear");ci_gx=0;ci_gy=0;}
CIG void setcolor(int c){ci_gc=c;}
CIG int getcolor(void){return ci_gc;}
CIG void setbkcolor(int c){ci_gbk=c;ci_g("bk %d",c);}
CIG int getbkcolor(void){return ci_gbk;}
CIG int getmaxx(void){return ci_gW-1;}
CIG int getmaxy(void){return ci_gH-1;}
CIG int getmaxcolor(void){return 15;}
CIG int getx(void){return ci_gx;}
CIG int gety(void){return ci_gy;}
CIG void moveto(int x,int y){ci_gx=x;ci_gy=y;}
CIG void moverel(int dx,int dy){ci_gx+=dx;ci_gy+=dy;}
CIG void setwritemode(int m){(void)m;}
CIG void setlinestyle(int s,unsigned p,int t){(void)p;ci_gls=s;ci_gw=t<1?1:t;}
CIG void setfillstyle(int p,int c){ci_gfp=p;ci_gfc=c;}
CIG void settextstyle(int f,int d,int s){(void)f;ci_gdir=d;ci_gsz=s<1?1:s;}
CIG void settextjustify(int h,int v){ci_gjh=h;ci_gjv=v;}
CIG void line(int x1,int y1,int x2,int y2){ci_g("line %d %d %d %d %d %d %d",x1,y1,x2,y2,ci_gc,ci_gw,ci_gls);}
CIG void lineto(int x,int y){line(ci_gx,ci_gy,x,y);ci_gx=x;ci_gy=y;}
CIG void linerel(int dx,int dy){lineto(ci_gx+dx,ci_gy+dy);}
CIG void rectangle(int l,int t,int r,int b){ci_g("rect %d %d %d %d %d %d %d",l,t,r,b,ci_gc,ci_gw,ci_gls);}
CIG void bar(int l,int t,int r,int b){ci_g("bar %d %d %d %d %d",l,t,r,b,ci_gfill());}
CIG void bar3d(int l,int t,int r,int b,int d,int top){bar(l,t,r,b);rectangle(l,t,r,b);if(d>0){line(r,t,r+d,t-d);line(r+d,t-d,r+d,b-d);line(r+d,b-d,r,b);if(top){line(l,t,l+d,t-d);line(l+d,t-d,r+d,t-d);}}}
CIG void circle(int x,int y,int r){ci_g("arc %d %d 0 360 %d %d %d %d %d",x,y,r,r,ci_gc,ci_gw,ci_gls);}
CIG void arc(int x,int y,int s,int e,int r){ci_g("arc %d %d %d %d %d %d %d %d %d",x,y,s,e,r,r,ci_gc,ci_gw,ci_gls);}
CIG void ellipse(int x,int y,int s,int e,int xr,int yr){ci_g("arc %d %d %d %d %d %d %d %d %d",x,y,s,e,xr,yr,ci_gc,ci_gw,ci_gls);}
CIG void fillellipse(int x,int y,int xr,int yr){ci_g("fell %d %d %d %d %d %d %d %d",x,y,xr,yr,ci_gfill(),ci_gc,ci_gw,ci_gls);}
CIG void pieslice(int x,int y,int s,int e,int r){ci_g("pie %d %d %d %d %d %d %d %d %d %d",x,y,s,e,r,r,ci_gfill(),ci_gc,ci_gw,ci_gls);}
CIG void sector(int x,int y,int s,int e,int xr,int yr){ci_g("pie %d %d %d %d %d %d %d %d %d %d",x,y,s,e,xr,yr,ci_gfill(),ci_gc,ci_gw,ci_gls);}
CIG void putpixel(int x,int y,int c){ci_g("pix %d %d %d",x,y,c);}
CIG unsigned getpixel(int x,int y){(void)x;(void)y;return 0;}
CIG void floodfill(int x,int y,int border){ci_g("flood %d %d %d %d",x,y,border,ci_gfill());}
CIG void drawpoly(int n,const int*p){ci_gpoly(0,-1,n,p);}
CIG void fillpoly(int n,const int*p){ci_gpoly(1,ci_gfill(),n,p);}
CIG int textwidth(const char*s){return (int)strlen(s)*8*ci_gsz;}
CIG int textheight(const char*s){(void)s;return 8*ci_gsz;}
CIG void outtextxy(int x,int y,const char*s){ci_gtext(x,y,s);}
CIG void outtext(const char*s){ci_gtext(ci_gx,ci_gy,s);if(!ci_gdir)ci_gx+=textwidth(s);}
CIG void delay(unsigned ms){ci_g("delay %u",ms);if(++ci_gframes>CI_MAXF*2)ci_gend();}
CIG int kbhit(void){if(ci_gframes>=CI_MAXF||++ci_gspin>5000)return 1;return 0;}
CIG int getch(void){int c=fgetc(stdin);if(c!=EOF)return c;if(++ci_gspin>5000)ci_gend();return 0;}
CIG int getche(void){return getch();}
/* Once the graphics window is open, getchar() is used to "hold the window": never block. */
CIG int ci_ggetchar(void){if(!ci_ginited)return ci_getchar();{int c=fgetc(stdin);if(c!=EOF)return c;if(++ci_gspin>5000)ci_gend();return '\n';}}
#undef getchar
#define getchar ci_ggetchar
`;
