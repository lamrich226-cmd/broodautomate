# Exporte le programme décodé pour l'émulateur
import sys,pickle
sys.path.insert(0,'/home/claude/enquete')
from r32c import *
L=sys.argv[1]; d=lire(L); ins=pickle.load(open('/home/claude/enquete/%s.pkl'%L,'rb'))[0]
out=open('/home/claude/enquete/emu/%s.txt'%L,'w'); n=0; mn=set()
for a in sorted(ins):
    r=d.dec(a)
    if not r: continue
    ops=[]
    for x in r[2]:
        k=x[2]; v=x[3]; ind='*' if len(x)>4 and x[4] else ''
        if k=='r': o='r:%s'%v
        elif k=='fb': o='fb:%d'%v[1]
        elif k=='abs': o='abs:%d'%((v[1] if isinstance(v,tuple) else v)&0xFFFFFFFF)
        elif k=='sb': o='sb:%d'%(v[1] if isinstance(v,tuple) else v)
        elif k=='an': o='an:%s:%d'%(v[1],v[2])
        elif k=='imm': o='imm:%d'%v
        elif k=='bit': o='bit:%d'%v
        elif k=='code': o='code:%d'%v
        elif k=='c': o='c:%s'%v
        elif k=='flg': o='flg:%s'%x[0]
        elif k=='l': o='l:%s'%','.join(v)
        elif k=='sp': o='sp:%d'%v
        else: o='?:%s'%k
        ops.append(ind+o)
    out.write('%d %d %s %s\n'%(a,r[0],r[1],' '.join(ops))); n+=1; mn.add(r[1])
print(L,n,'instructions exportées',len(mn),'types')
