// Émulateur Renesas R32C/100 : exécute le programme FAS décodé (instructions exportées par export.py)
#pragma once
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
#include <unordered_map>
#include <functional>
#include <map>
#include <set>
typedef uint8_t u8; typedef uint16_t u16; typedef uint32_t u32; typedef int32_t i32; typedef uint64_t u64; typedef int64_t i64;
static const u32 BASE=0xFFF80000u;
enum K{R,FB_,ABS,SB_,AN,IMM,BIT,CODE,CR,FLGK,LST,SPK};
struct Op{K k;bool ind;int r;i64 v;std::string s;};
struct Ins{u32 a;int len;std::string m;int id;int sz;int cc;int sz2;std::vector<Op> o;};
static const char* CND[16]={"LTU/NC","LEU","NE","PZ","NO","GT","GE","c7","GEU/C","GTU","EQ","N","O","LE","LT","c15"};
static const char* RBn[8]={"R0L","R0H","R2L","R2H","R1L","R1H","R3L","R3H"};
static const char* RWn[8]={"R0","R2","R1","R3","R4","R6","R5","R7"};
static const char* RLn[8]={"R2R0","R3R1","R6R4","R7R5","A0","A1","A2","A3"};
enum M{ADD,ADC,SUB,SBB,CMP,AND,OR,XOR,TST,MOV,MAX,MIN,MUL,MULU,DIV,DIVU,EXTS,EXTZ,NEG,NOT,ABS_,INC,DEC,ADCF,ROLC,RORC,POP,SHL,SHA,ROT,BTST,BSET,BCLR,BNOT,BTSTC,BTSTS,BM,SC,XCHG,J,JMP,JSR,JMPIW,JMPIL,JSRIL,JSRIW,RTS,ENTER,EXITD,REIT,NOP,MOVA,PUSHA,PUSH,PUSHM,POPM,PUSHC,POPC,LDC,STC,FSET,FCLR,LDIPL,SMOVF,SSTR,SMOVU,SCMPU,EDIV,EDIVU,EMUL,EMULU,INDEX1,INDEX2,INDEXB,WAIT,UND,BRK,INCONNU};
struct Cpu{
  u8 *ram; std::vector<u8> rom; std::vector<Ins> ins; std::unordered_map<u32,int> idx;
  u32 r[8]={0}, FB=0,SB=0,SP=0,PC=0,INTB=0; bool C=0,D=0,Z=0,S=0,B=0,O=0,I=1,U=0; int IPL=0;
  u64 n=0; int ixm=0; u32 ixv=0;           // INDEX en attente
  bool halt=false; std::string err;
  std::unordered_map<u32,std::function<void(Cpu&)>> hook;
  std::function<void(u32,u32,int)> surEcriture; std::function<u32(u32,int,u32)> surLecture;
  static const u32 RAMN=0x100000;
  Cpu(){ ram=(u8*)calloc(RAMN,1); }
  static int cid(const std::string&s){ for(int i=0;i<16;i++) if(s==CND[i]) return i; return -1; }
  void charger(const char* txt,const char* bin){
    FILE*f=fopen(bin,"rb"); fseek(f,0,SEEK_END); long l=ftell(f); rewind(f); rom.resize(l); if(fread(rom.data(),1,l,f)!=(size_t)l) exit(3); fclose(f);
    f=fopen(txt,"r"); char buf[4096];
    static const std::map<std::string,int> T={{"ADD",ADD},{"ADC",ADC},{"SUB",SUB},{"SBB",SBB},{"CMP",CMP},{"AND",AND},{"OR",OR},{"XOR",XOR},{"TST",TST},{"MOV",MOV},{"MAX",MAX},{"MIN",MIN},{"MUL",MUL},{"MULU",MULU},{"DIV",DIV},{"DIVU",DIVU},{"EXTS",EXTS},{"EXTZ",EXTZ},{"NEG",NEG},{"NOT",NOT},{"ABS",ABS_},{"INC",INC},{"DEC",DEC},{"ADCF",ADCF},{"ROLC",ROLC},{"RORC",RORC},{"POP",POP},{"SHL",SHL},{"SHA",SHA},{"ROT",ROT},{"BTST",BTST},{"BTST:S",BTST},{"BSET",BSET},{"BCLR",BCLR},{"BNOT",BNOT},{"BTSTC",BTSTC},{"BTSTS",BTSTS},{"XCHG",XCHG},{"RTS",RTS},{"ENTER",ENTER},{"EXITD",EXITD},{"REIT",REIT},{"NOP",NOP},{"MOVA",MOVA},{"PUSHA",PUSHA},{"PUSH",PUSH},{"PUSHM",PUSHM},{"POPM",POPM},{"PUSHC",PUSHC},{"POPC",POPC},{"LDC",LDC},{"STC",STC},{"FSET",FSET},{"FCLR",FCLR},{"LDIPL",LDIPL},{"SMOVF",SMOVF},{"SSTR",SSTR},{"SMOVU",SMOVU},{"SCMPU",SCMPU},{"EDIV",EDIV},{"EDIVU",EDIVU},{"EMUL",EMUL},{"EMULU",EMULU},{"INDEX1",INDEX1},{"INDEX2",INDEX2},{"INDEXB",INDEXB},{"WAIT",WAIT},{"UND",UND},{"BRK",BRK}};
    while(fgets(buf,sizeof buf,f)){
      Ins x; char*sv=0; char*t=strtok_r(buf," \n",&sv); x.a=strtoul(t,0,10); x.len=atoi(strtok_r(0," \n",&sv)); x.m=strtok_r(0," \n",&sv); x.sz=4; x.sz2=0; x.cc=-1; x.id=INCONNU;
      std::string m=x.m; std::string suf; size_t p=m.rfind('.'); if(p!=std::string::npos){suf=m.substr(p+1); m=m.substr(0,p);}
      if(suf=="B")x.sz=1; else if(suf=="W")x.sz=2; else if(suf=="L")x.sz=4; else if(suf=="BW"){x.sz=1;x.sz2=2;} else if(suf=="BL"){x.sz=1;x.sz2=4;} else if(suf=="WL"){x.sz=2;x.sz2=4;}
      auto it=T.find(m); if(it!=T.end()) x.id=it->second;
      else if(m=="JMP") x.id=JMP; else if(m=="JSR") x.id=JSR; else if(m=="JMPI") x.id=suf=="W"?JMPIW:JMPIL; else if(m=="JSRI") x.id=suf=="W"?JSRIW:JSRIL;
      else if(m.compare(0,2,"BM")==0){x.id=BM;x.cc=cid(m.substr(2));} else if(m.compare(0,2,"SC")==0){x.id=SC;x.cc=cid(m.substr(2));} else if(m[0]=='J'){x.id=J;x.cc=cid(m.substr(1));}
      while((t=strtok_r(0," \n",&sv))){ Op o; o.ind=false;o.r=0;o.v=0; if(*t=='*'){o.ind=true;t++;} char*c=strchr(t,':'); std::string k(t,c-t); std::string v(c+1);
        if(k=="r"){o.k=R;o.s=v;o.r=-1; for(int i=0;i<8;i++){ if(v==RBn[i]) o.r=i; else if(v==RWn[i]) o.r=8+i; else if(v==RLn[i]) o.r=16+i; } if(v=="SP") o.r=24; if(v.compare(0,3,"b1:")==0) o.r=-2;}
        else if(k=="fb"){o.k=FB_;o.v=atoll(v.c_str());} else if(k=="abs"){o.k=ABS;o.v=(u32)strtoull(v.c_str(),0,10);} else if(k=="sb"){o.k=SB_;o.v=atoll(v.c_str());}
        else if(k=="an"){o.k=AN;o.r=v[1]-'0';o.v=atoll(v.c_str()+3);} else if(k=="imm"){o.k=IMM;o.v=atoll(v.c_str());} else if(k=="bit"){o.k=BIT;o.v=atoll(v.c_str());} else if(k=="code"){o.k=CODE;o.v=(u32)strtoull(v.c_str(),0,10);}
        else if(k=="c"){o.k=CR;o.s=v;} else if(k=="flg"){o.k=FLGK;o.s=v;} else if(k=="l"){o.k=LST;o.s=v;} else if(k=="sp"){o.k=SPK;o.v=atoll(v.c_str());} else o.k=IMM;
        x.o.push_back(o);} 
      idx[x.a]=ins.size(); ins.push_back(x);
    }
    fclose(f);
  }
  u8 rd8(u32 a){ if(a>=BASE) return rom[a-BASE]; if(a<RAMN) return ram[a]; return 0xFF; }
  u32 rd(u32 a,int s){ u32 v=0; for(int i=0;i<s;i++) v|=(u32)rd8(a+i)<<(8*i); if(surLecture&&a<0x400) v=surLecture(a,s,v); return v; }
  void wr(u32 a,u32 v,int s){ if(a<RAMN) for(int i=0;i<s;i++) if(a+i<RAMN) ram[a+i]=v>>(8*i); if(surEcriture) surEcriture(a,v,s); }
  static u32 mk(int s){ return s==1?0xFFu:s==2?0xFFFFu:0xFFFFFFFFu; } static u32 ms(int s){ return s==1?0x80u:s==2?0x8000u:0x80000000u; }
  static i64 sx(u32 v,int s){ return s==1?(i64)(int8_t)v:s==2?(i64)(int16_t)v:(i64)(i32)v; }
  u32 greg(int q){ if(q==24) return SP; if(q>=16) return r[q-16]; if(q>=8){ static const int m[8]={0,0,1,1,2,2,3,3},h[8]={0,1,0,1,0,1,0,1}; q-=8; return (r[m[q]]>>(16*h[q]))&0xFFFF; } static const int m[8]={0,0,0,0,1,1,1,1}; return (r[m[q]]>>(8*(q&3)))&0xFF; }
  void sreg(int q,u32 v){ if(q==24){SP=v;return;} if(q>=16){r[q-16]=v;return;} if(q>=8){ static const int m[8]={0,0,1,1,2,2,3,3},h[8]={0,1,0,1,0,1,0,1}; q-=8; int s=16*h[q]; r[m[q]]=(r[m[q]]&~(0xFFFFu<<s))|((v&0xFFFF)<<s); return; } static const int m[8]={0,0,0,0,1,1,1,1}; int s=8*(q&3); r[m[q]]=(r[m[q]]&~(0xFFu<<s))|((v&0xFF)<<s); }
  u32 ea(const Op&o,int s,bool ix){ u32 a; switch(o.k){case FB_:a=FB+(i32)o.v;break;case ABS:a=(u32)o.v;break;case SB_:a=SB+(i32)o.v;break;case AN:a=r[4+o.r]+(i32)o.v;break;case SPK:a=SP+(i32)o.v;break;default:stop("adresse impossible");return 0;} if(o.ind) a=rd(a,4); if(ix) a+=ixv*s; return a; }
  bool ix1=false,ix2=false;
  u32 get(const Op&o,int s,bool ix=false){ if(o.k==IMM) return (u32)o.v&mk(s); if(o.k==R){ if(o.r<0){stop("banque 1");return 0;} return greg(o.r)&mk(s);} return rd(ea(o,s,ix),s); }
  void put(const Op&o,u32 v,int s,bool ix=false){ if(o.k==R){ if(o.r<0){stop("banque 1");return;} sreg(o.r,v&mk(s)); } else wr(ea(o,s,ix),v&mk(s),s); }
  void stop(const std::string&e){ if(!halt){halt=true; char b[64]; snprintf(b,sizeof b," a %08X",PC); err=e+b;} }
  void push(u32 v){ SP-=4; wr(SP,v,4);} u32 pop(){ u32 v=rd(SP,4); SP+=4; return v; }
  void nz(u32 v,int s){ v&=mk(s); Z=v==0; S=(v&ms(s))!=0; }
  u32 addf(u32 a,u32 b,u32 c,int s){ u64 t=(u64)(a&mk(s))+(b&mk(s))+c; u32 v=(u32)t&mk(s); C=(t>>(8*s))&1; O=((~(a^b)&(a^v))&ms(s))!=0; nz(v,s); return v; }
  u32 subf(u32 a,u32 b,u32 bor,int s){ u64 x=a&mk(s),y=(u64)(b&mk(s))+bor; u32 v=(u32)(x-y)&mk(s); C=x>=y; O=(((a^b)&(a^v))&ms(s))!=0; nz(v,s); return v; }
  bool cond(int c){ switch(c){case 0:return !C;case 1:return !(C&&!Z);case 2:return !Z;case 3:return !S;case 4:return !O;case 5:return !((S!=O)||Z);case 6:return S==O;case 8:return C;case 9:return C&&!Z;case 10:return Z;case 11:return S;case 12:return O;case 13:return (S!=O)||Z;case 14:return S!=O;} stop("condition");return false; }
  u32 flg(){ return C|(D<<1)|(Z<<2)|(S<<3)|(B<<4)|(O<<5)|(I<<6)|(U<<7)|(IPL<<12); }
  void sflg(u32 v){ C=v&1;D=v>>1&1;Z=v>>2&1;S=v>>3&1;B=v>>4&1;O=v>>5&1;I=v>>6&1;U=v>>7&1;IPL=v>>12&7; }
  u32* creg(const std::string&s){ if(s=="SB")return &SB; if(s=="FB")return &FB; if(s=="SP"||s=="ISP")return &SP; if(s=="INTB")return &INTB; static u32 vide; return &vide; }
  void interrompre(u32 v){ push(flg()); push(PC); I=0; PC=v; }
  std::function<void(Cpu&,const Ins&)> trace;
  void pas(){
    if(halt) return;
    auto h=hook.find(PC); if(h!=hook.end()){ u32 p0=PC; h->second(*this); if(PC==p0) PC=pop(); return; }
    auto it=idx.find(PC); if(it==idx.end()){ stop("instruction inconnue"); return; }
    const Ins&x=ins[it->second]; if(trace) trace(*this,x);
    u32 nx=PC+x.len; n++; const std::vector<Op>&o=x.o; int s=x.sz;
    bool i1=(ixm==1||ixm==3), i2=(ixm==2||ixm==3); 
    int nixm=0; u32 nixv=0;
    // operandes : 1er = src (o[0]), 2e = dst (o[1]) ; INDEX1 agit sur le 1er operande memoire de l'instruction (src, ou dst si src n'est pas une memoire)
    auto mem=[&](const Op&p){return p.k==FB_||p.k==ABS||p.k==SB_||p.k==AN||p.k==SPK;};
    bool xs=false,xd=false; if(ixm){ if(o.size()==1){ xd=xs=mem(o[0]); } else if(o.size()>=2){ bool a=mem(o[0]),b=mem(o[1]); if(ixm==1){ if(a) xs=true; else xd=b; } else if(ixm==2) xd=b; else {xs=a;xd=b;} } }
    (void)i1;(void)i2;
    switch(x.id){
      case MOV:{u32 v=get(o[0],s,xs); put(o[1],v,s,xd); nz(v,s);}break;
      case ADD:{u32 a=get(o[1],s,xd),b=get(o[0],s,xs); if(o[1].k==R&&o[1].r==24){SP=a+b;} else put(o[1],addf(a,b,0,s),s,xd);}break;
      case ADC:put(o[1],addf(get(o[1],s,xd),get(o[0],s,xs),C,s),s,xd);break;
      case SUB:put(o[1],subf(get(o[1],s,xd),get(o[0],s,xs),0,s),s,xd);break;
      case SBB:put(o[1],subf(get(o[1],s,xd),get(o[0],s,xs),!C,s),s,xd);break;
      case CMP:subf(get(o[1],s,xd),get(o[0],s,xs),0,s);break;
      case AND:{u32 v=get(o[1],s,xd)&get(o[0],s,xs);put(o[1],v,s,xd);nz(v,s);}break;
      case OR:{u32 v=get(o[1],s,xd)|get(o[0],s,xs);put(o[1],v,s,xd);nz(v,s);}break;
      case XOR:{u32 v=get(o[1],s,xd)^get(o[0],s,xs);put(o[1],v,s,xd);nz(v,s);}break;
      case TST:nz(get(o[1],s,xd)&get(o[0],s,xs),s);break;
      case MAX:{i64 a=sx(get(o[1],s,xd),s),b=sx(get(o[0],s,xs),s);if(b>a)put(o[1],(u32)b,s,xd);}break;
      case MIN:{i64 a=sx(get(o[1],s,xd),s),b=sx(get(o[0],s,xs),s);if(b<a)put(o[1],(u32)b,s,xd);}break;
      case MUL:{i64 v=sx(get(o[1],s,xd),s)*sx(get(o[0],s,xs),s);O=v!=sx((u32)v&mk(s),s);put(o[1],(u32)v,s,xd);}break;
      case MULU:{u64 v=(u64)get(o[1],s,xd)*get(o[0],s,xs);O=v>mk(s);put(o[1],(u32)v,s,xd);}break;
      case DIV:{i64 a=sx(get(o[1],s,xd),s),b=sx(get(o[0],s,xs),s);O=b==0;if(b)put(o[1],(u32)(a/b),s,xd);}break;
      case DIVU:{u32 a=get(o[1],s,xd),b=get(o[0],s,xs);O=b==0;if(b)put(o[1],a/b,s,xd);}break;
      case EXTZ:{ u32 sv=ixv; u32 v=get(o[0],s,xs); ixv=sv; put(o[1],v,x.sz2,xd); nz(v,x.sz2);}break;
      case EXTS:{ u32 v=(u32)sx(get(o[0],s,xs),s); put(o[1],v,x.sz2,xd); nz(v,x.sz2);}break;
      case NEG:{u32 v=subf(0,get(o[0],s,xd),0,s);put(o[0],v,s,xd);}break;
      case NOT:{u32 v=~get(o[0],s,xd);put(o[0],v,s,xd);nz(v,s);}break;
      case ABS_:{i64 v=sx(get(o[0],s,xd),s);if(v<0)v=-v;put(o[0],(u32)v,s,xd);nz((u32)v,s);}break;
      case INC:{u32 v=get(o[0],s,xd)+1;put(o[0],v,s,xd);nz(v,s);}break;
      case DEC:{u32 v=get(o[0],s,xd)-1;put(o[0],v,s,xd);nz(v,s);}break;
      case ADCF:put(o[0],addf(get(o[0],s,xd),0,C,s),s,xd);break;
      case ROLC:{u32 a=get(o[0],s,xd);bool c=a&ms(s);a=(a<<1)|C;C=c;put(o[0],a,s,xd);nz(a,s);}break;
      case RORC:{u32 a=get(o[0],s,xd);bool c=a&1;a=(a>>1)|(C?ms(s):0);C=c;put(o[0],a,s,xd);nz(a,s);}break;
      case POP:put(o[0],pop(),s,xd);break;
      case SHL:case SHA:{ int k=o[0].k==R?(int)(int8_t)greg(o[0].r):(int)o[0].v; if(k==0)break; u64 a=get(o[1],s,xd); int w=8*s; if(k>0){ for(int i=0;i<k;i++){C=(a>>(w-1))&1;a=(a<<1)&mk(s);} } else { for(int i=0;i<-k;i++){C=a&1; bool h=x.id==SHA&&(a&ms(s)); a=(a>>1)|(h?ms(s):0);} } put(o[1],(u32)a,s,xd); nz((u32)a,s);}break;
      case ROT:{ int k=o[0].k==R?(int)(int8_t)greg(o[0].r):(int)o[0].v; if(k==0)break; u64 a=get(o[1],s,xd); int w=8*s; int kk=((k%w)+w)%w; a=((a<<kk)|(a>>(w-kk)))&mk(s); put(o[1],(u32)a,s,xd); nz((u32)a,s); C=k>0?(a&1):((a>>(w-1))&1);}break;
      case BTST:{u32 v=get(o[1],1,xd);bool b=(v>>o[0].v)&1;C=b;Z=!b;}break;
      case BSET:put(o[1],get(o[1],1,xd)|(1u<<o[0].v),1,xd);break;
      case BCLR:put(o[1],get(o[1],1,xd)&~(1u<<o[0].v),1,xd);break;
      case BNOT:put(o[1],get(o[1],1,xd)^(1u<<o[0].v),1,xd);break;
      case BTSTC:{u32 v=get(o[1],1,xd);bool b=(v>>o[0].v)&1;C=b;Z=!b;put(o[1],v&~(1u<<o[0].v),1,xd);}break;
      case BTSTS:{u32 v=get(o[1],1,xd);bool b=(v>>o[0].v)&1;C=b;Z=!b;put(o[1],v|(1u<<o[0].v),1,xd);}break;
      case BM:{u32 v=get(o[1],1,xd);v=cond(x.cc)?v|(1u<<o[0].v):v&~(1u<<o[0].v);put(o[1],v,1,xd);}break;
      case SC:put(o[0],cond(x.cc)?1:0,s,xd);break;
      case XCHG:{u32 a=get(o[0],s),b=get(o[1],s);put(o[0],b,s);put(o[1],a,s);}break;
      case J:if(cond(x.cc)) nx=(u32)o[0].v;break;
      case JMP:nx=(u32)o[0].v;break;
      case JSR:push(nx);nx=(u32)o[0].v;break;
      case JMPIW:{u32 a=ea(o[0],2,ixm!=0);nx=PC+(i32)(int16_t)rd(a,2);}break;
      case JMPIL:nx=get(o[0],4,xs);break;
      case JSRIL:{u32 t=get(o[0],4,xs);push(nx);nx=t;}break;
      case JSRIW:{u32 a=get(o[0],2,xs);push(nx);nx=PC+(i32)(int16_t)a;}break;
      case RTS:nx=pop();break;
      case ENTER:push(FB);FB=SP;SP-=(u32)o[0].v;break;
      case EXITD:SP=FB;FB=pop();nx=pop();break;
      case REIT:nx=pop();sflg(pop());break;
      case NOP:break;
      case MOVA:put(o[1],ea(o[0],1,false),4);break;
      case PUSHA:push(ea(o[0],1,false));break;
      case PUSH:push(o[0].k==IMM?(u32)o[0].v:get(o[0],s,xs));break;
      case PUSHM:{ const std::string&l=o[0].s; if(l.find("SB")!=std::string::npos) push(SB); for(int i=7;i>=0;i--) if(l.find(RLn[i])!=std::string::npos) push(r[i]);}break;
      case POPM:{ const std::string&l=o[0].s; for(int i=0;i<8;i++) if(l.find(RLn[i])!=std::string::npos) r[i]=pop(); if(l.find("SB")!=std::string::npos) SB=pop();}break;
      case PUSHC:push(o[0].s=="FLG"?flg():*creg(o[0].s));break;
      case POPC:{u32 v=pop(); if(o[0].s=="FLG") sflg(v); else *creg(o[0].s)=v;}break;
      case LDC:{u32 v=get(o[0],4); if(o[1].s=="FLG") sflg(v); else *creg(o[1].s)=v;}break;
      case STC:put(o[1],o[0].s=="FLG"?flg():*creg(o[0].s),4);break;
      case FSET:case FCLR:{bool v=x.id==FSET; char c=o[0].s[0]; if(c=='C')C=v;else if(c=='D')D=v;else if(c=='Z')Z=v;else if(c=='S')S=v;else if(c=='B')B=v;else if(c=='O')O=v;else if(c=='I')I=v;else U=v;}break;
      case LDIPL:IPL=(int)o[0].v;break;
      case SMOVF:while(r[3]&0xFFFFFF){ wr(r[5],rd(r[4],s),s); r[4]+=s; r[5]+=s; r[3]--; }break;
      case SSTR:while(r[3]&0xFFFFFF){ wr(r[5],r[0],s); r[5]+=s; r[3]--; }break;
      case SMOVU:{u8 c;do{c=rd8(r[4]++);wr(r[5]++,c,1);}while(c);}break;
      case SCMPU:{u8 a,b;do{a=rd8(r[4]++);b=rd8(r[5]++);}while(a==b&&a);Z=a==b;C=a>=b;S=((u8)(a-b))&0x80;}break;
      case EDIV:case EDIVU:case EMUL:case EMULU:{ int q=o[1].r; bool sg=x.id==EDIV||x.id==EMUL; bool dv=x.id==EDIV||x.id==EDIVU; u32 b=get(o[0],s,xs);
          if(s==1){ static const int W[8]={8,0,9,0,10,0,11,0}; int w=W[q]; u32 a=greg(w); if(dv){ if(b==0){O=1;break;} if(sg){int A=(int16_t)a,Bb=(int8_t)b;int qv=A/Bb,rv=A%Bb;O=qv<-128||qv>127;sreg(w,((rv&0xFF)<<8)|(qv&0xFF));} else {u32 qv=a/b,rv=a%b;O=qv>255;sreg(w,((rv&0xFF)<<8)|(qv&0xFF));} } else { u32 v=sg?(u32)((int)(int8_t)a*(int)(int8_t)b):((a&0xFF)*b); sreg(w,v); } }
          else if(s==2){ int w=q-8; int W=w==0?0:w==2?1:w==4?2:w==6?3:-1; if(W<0){stop("EDIV.W registre");break;} u32 a=r[W]; if(dv){ if(b==0){O=1;break;} if(sg){i64 A=(i32)a;int Bb=(int16_t)b;i64 qv=A/Bb,rv=A%Bb;O=qv<-32768||qv>32767;r[W]=((u32)(rv&0xFFFF)<<16)|(u32)(qv&0xFFFF);} else {u32 qv=a/b,rv=a%b;O=qv>0xFFFF;r[W]=((rv&0xFFFF)<<16)|(qv&0xFFFF);} } else r[W]=sg?(u32)((i32)(int16_t)a*(i32)(int16_t)b):(a&0xFFFF)*b; }
          else { int w=q-16; int lo=w==0?0:w==2?2:w==4?4:w==6?6:-1, hi=lo+1; if(lo<0){stop("EDIV.L registre");break;} if(dv){ if(b==0){O=1;break;} u64 a=((u64)r[hi]<<32)|r[lo]; if(sg){i64 A=(i64)a;i64 qv=A/(i32)b,rv=A%(i32)b;r[lo]=(u32)qv;r[hi]=(u32)rv;} else {u64 qv=a/b,rv=a%b;O=qv>0xFFFFFFFFull;r[lo]=(u32)qv;r[hi]=(u32)rv;} } else { u64 v=sg?(u64)((i64)(i32)r[lo]*(i64)(i32)b):(u64)r[lo]*b; r[lo]=(u32)v; r[hi]=(u32)(v>>32);} } }break;
      case INDEX1:nixm=1;nixv=get(o[0],s);break;
      case INDEX2:nixm=2;nixv=get(o[0],s);break;
      case INDEXB:nixm=3;nixv=get(o[0],s);break;
      case WAIT:break;
      default:stop("instruction non prevue "+x.m);
    }
    ixm=nixm; ixv=nixv; if(!halt) PC=nx;
  }
  // appelle une fonction et l'exécute jusqu'au retour (sans temps)
  void appeler(u32 f,u64 max=50000000){ u32 sp0=SP; push(0xDEAD0000u); PC=f; u64 n0=n; while(!halt&&!(PC==0xDEAD0000u&&SP==sp0)){ pas(); if(n-n0>max){stop("trop long");} } }
};
