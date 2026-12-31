// Co-simulation : VRAI programme FAS (émulé) <-> VRAI moteur du boîtier, liaison 9600 bauds avec défauts
#include "r32c.hpp"
#include MOTEUR
#include <ucontext.h>
#include <deque>
#include <random>
using namespace std;
static Cpu c; static uint64_t T=0; static mt19937 rng;
static double pOct=0, pTrameB2M=0, pTrameM2B=0;       // octet abîmé ; trame entière perdue
static uint64_t RE_perdu=0; static bool verbeux=false;
static deque<u8> b2m, m2b; static deque<u8> txm; static bool txOcc=false; static u8 txOct;
static int filtreB2M=0; // scénario ciblé : perdre le n-ieme ACK du boitier
static double U(){ return uniform_real_distribution<double>(0,1)(rng); }
static u8 bruit(u8 b){ return U()<pOct ? b^(1<<(rng()%8)) : b; }
static ucontext_t cxM,cxB; static char pile[1<<20];
static void isr(u32 v){ u32 r[8],FB=c.FB,SB=c.SB; memcpy(r,c.r,sizeof r); int im=c.ixm;u32 iv=c.ixv; c.ixm=0; u32 pc=c.PC,sp=c.SP; bool f[8]={c.C,c.Z,c.S,c.O,c.I};
  c.PC=0xDEAD1000u; c.interrompre(v); u64 n0=c.n; while(!c.halt&&c.PC!=0xDEAD1000u){ c.pas(); if(c.n-n0>200000) c.stop("isr"); }
  c.PC=pc;c.SP=sp;memcpy(c.r,r,sizeof r);c.FB=FB;c.SB=SB;c.ixm=im;c.ixv=iv;c.C=f[0];c.Z=f[1];c.S=f[2];c.O=f[3];c.I=f[4]; }
static bool perdreM=false; static int finTx=0;
static void ms1(){ T++; isr(0xFFFA4568u);
  if(txOcc){ txOcc=false; if(!perdreM) m2b.push_back(bruit(txOct)); isr(0xFFFAF6F8u); }
  if(!b2m.empty()){ u8 o=b2m.front(); b2m.pop_front(); if(c.ram[0x1CD]&4){ c.ram[0x1CE]=o; c.ram[0x1CF]=0; isr(0xFFFAF684u);} else RE_perdu++; }
  swapcontext(&cxM,&cxB); }
struct IO: ba::MoteurDdcmp::Io{ int available()override{return m2b.size();} int read()override{ if(m2b.empty())return -1; int v=m2b.front(); m2b.pop_front(); return v;} uint32_t ms()override{return T;}
  void write(const uint8_t*b,size_t n)override{ if(verbeux){printf("%8llu  B> ",(unsigned long long)T);for(size_t i=0;i<n;i++)printf("%02X ",b[i]);puts("");}
    if(filtreB2M&&n==8&&b[1]==1&&--filtreB2M==0){ if(verbeux)puts("          ^^^ PERDU"); return; }
    if(U()<pTrameB2M) return; for(size_t i=0;i<n;i++) b2m.push_back(bruit(b[i])); }
  void wait(uint32_t n)override{ for(uint32_t i=0;i<n;i++) swapcontext(&cxB,&cxM);} };
static int lancees=0,evg=0; static map<string,int> err; static int okL=0,koL=0,rapM=0; static uint64_t relire=0; static uint64_t fini=0;
struct EC: ba::MoteurDdcmp::Ecouteur{ void journal(const string&t,char n)override{ if(verbeux) printf("%8llu     [%c] %s\n",(unsigned long long)T,n,t.substr(0,150).c_str()); }
  void brut(bool e,const uint8_t*o,size_t n)override{ if(verbeux&&!e){printf("%8llu  M> ",(unsigned long long)T);for(size_t i=0;i<n&&i<30;i++)printf("%02X ",o[i]);puts("");} }
  void rapport(const string&t,bool mm,int,const string&)override{ if(mm){rapM++; relire=T+5000;} if(verbeux) printf("RAPPORT %zu octets%s\n",t.size(),mm?" (machine)":""); }
  void lectureFinie(bool ok,bool,const string&e)override{ if(ok)okL++; else {koL++; err[e.substr(0,45)]++;} fini=T; }
  bool heure(ba::HeureLocale&h)override{ h={31,12,26,6,0,0}; return true; } };
static IO io; static EC ec; static ba::MoteurDdcmp* mot; static uint64_t periode=20000,proch=1000;
static void boitier(){ for(;;){ mot->poll(); if((T>=proch||(relire&&T>=relire))&&!mot->lectureEnAttente()){ if(relire&&T>=relire)relire=0; proch=T+periode; {lancees++; mot->lire(2);}} swapcontext(&cxB,&cxM);} }
static void nul(Cpu&){}
int main(int ac,char**av){
  string L="L1"; int sc=0; uint64_t duree=3600000; double pEv=0; int seed=1; bool code0=true;(void)code0;
  for(int i=1;i<ac;i++){ string a=av[i]; if(a=="-L2")L="L2"; else if(a=="-v")verbeux=true; else if(a=="-ack")filtreB2M=atoi(av[++i]); else if(a=="-o")pOct=atof(av[++i]); else if(a=="-b")pTrameB2M=atof(av[++i]); else if(a=="-m")pTrameM2B=atof(av[++i]); else if(a=="-h")duree=atof(av[++i])*3600000; else if(a=="-s")seed=atoi(av[++i]); else if(a=="-ev")pEv=atof(av[++i]); else if(a=="-p")periode=atof(av[++i])*1000; else if(a=="-sc")sc=atoi(av[++i]); }
  rng.seed(seed); c.charger(("/home/claude/enquete/emu/"+L+".txt").c_str(),("/tmp/fwx/"+L+".bin").c_str()); c.SB=0x580;c.SP=0x3F000;c.FB=0x3F000;
  for(u32 a:{0xFFF970B8u,0xFFFDBB60u,0xFFF9A83Cu,0xFFF9A634u,0xFFF9A64Cu,0xFFF9A43Cu,0xFFF99BE4u,0xFFFA4A30u,0xFFFA4BC4u,0xFFF9D200u,0xFFF9CCE8u,0xFFFBA830u,0xFFFBA77Cu,0xFFFBA0F0u,0xFFFAF238u}) c.hook[a]=nul;
  c.hook[0xFFFAF108u]=[](Cpu&c){ c.ram[0x1CD]|=4; txOcc=false; };
  c.hook[0xFFF9A3D8u]=[](Cpu&c){ c.r[0]=0x8000; };
  c.hook[0xFFFDBF3Cu]=[](Cpu&c){ u32 n=c.r[0]; u32 r[8]; memcpy(r,c.r,sizeof r); u32 pc=c.PC; if(n>60000){c.stop("delai");return;} for(u32 i=0;i<n;i++) ms1(); memcpy(c.r,r,sizeof r); c.PC=pc; };
  c.surEcriture=[](u32 a,u32 v,int){ if(a==0x1CA){ txOcc=true; txOct=v; } };
  c.surLecture=[](u32 a,int,u32 v)->u32{ if(a==0x1CD) return v|2; if(a==0x1CC) return v|8; return v; };
  auto dl=c.hook[0xFFFDBF3Cu]; c.hook[0xFFFDBF3Cu]=nul; c.appeler(0xFFFA504Cu); c.ram[0x75A6]=5;c.ram[0x75A7]=0;c.ram[0x75A8]=5;c.ram[0x75AB]=1;c.ram[0x3231]=1; c.r[0]=0; c.appeler(0xFFFA3278u); c.hook[0xFFFDBF3Cu]=dl; c.ram[0x1CD]=5;
  if(c.halt){ for(int i=0;i<24;i++)printf("%08X ",c.rd(c.SP+4*i,4)); puts(""); printf("init %s\n",c.err.c_str()); return 1; }
  mot=new ba::MoteurDdcmp(io,ec); getcontext(&cxB); cxB.uc_stack.ss_sp=pile; cxB.uc_stack.ss_size=sizeof pile; cxB.uc_link=&cxM; makecontext(&cxB,boitier,0);
  uint64_t sourdDep=0; int sourd=0,codes=0; uint64_t tSourd=0; bool cs=false; 
  while(T<duree&&!c.halt){ c.appeler(0xFFFB8AA8u,2000000000ull); int att=5+rng()%30; for(int i=0;i<att;i++) ms1();
    if(pEv>0&&U()<pEv*att/3600000.0) { if(!(c.ram[0x37F5]&0x20)) evg++; c.ram[0x37F5]|=0x20; }
    if(c.ram[0x13C8]&1){ if(!sourdDep)sourdDep=T; else if(!cs&&T-sourdDep>6000){ cs=true; sourd++; printf("   %.3f h : SOURDE (type %d)\n",T/3600000.0,c.ram[0x145E]);} if(cs)tSourd+=att; if(cs&&T-sourdDep>600000){ c.ram[0x13C8]&=~1; } } else { sourdDep=0; cs=false; }
    { u32 k=c.rd(0x37EA,4); static u32 k0=0; if(k!=k0){ if(k){codes++; if(codes<4||verbeux) printf("   %.2f h : CODE CHANGE -> %02X %02X %02X %02X\n",T/3600000.0,k&255,k>>8&255,k>>16&255,k>>24);} k0=k; }
      if(k&&!sc){ memset(c.ram+0x37EA,0,4); k0=0; } if(sc==2&&T>60000&&T<60060) {c.ram[0x37EA]=2;c.ram[0x37EB]=1;k0=0x0102;} if(sc==2&&T>150000&&T<150060){ memset(c.ram+0x37EA,0,4); k0=0; if(verbeux)puts("--- COMMANDE 61"); } } }
  printf("%s %s graine %d: lectures ok %d ratees %d | envois machine %d/%d | codes changes %d | surdites %d%s%s\n",NOM,L.c_str(),seed,okL,koL,rapM,evg,codes,sourd,c.halt?" ARRET ":"",c.halt?c.err.c_str():"");
  if(c.halt){ for(int i=0;i<30;i++)printf("%08X ",c.rd(c.SP+4*i,4)); puts("");}
  for(auto&e:err) printf("     %d x %s\n",e.second,e.first.c_str()); }
