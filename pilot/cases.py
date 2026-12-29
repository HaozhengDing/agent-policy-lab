"""Six visible-suite probes (first two demonstrated) and 16 held-out cases per task.
The first two held-out cases are critical invariants. No caller sends hidden data to DSH.
"""
from random import Random

CASES={}

def register(key, items):
    if len(items)!=22:raise ValueError((key,len(items)))
    CASES[key] = dict(public=items[:6], hidden=items[6:])


def cli(*args,tty=True,rows=None):
    if rows is None: rows=[['ab',1],['x',-3],['ab',4],['--log',1]]
    return dict(argv=list(args),tty=tty,rows=rows)

register('CL1',[
    cli('ab'),cli('--format=csv','--log','debug',rows=[['a,b',1],['甲',2]]),
    cli('--format=jsonl','--theme=light','--no-color',rows=[['中文',1],['"q"',2]]),
    cli('-h','--format','--log=info'),cli('--log=quiet','--','--log'),cli('--format=csv','none'),
    cli(tty=False,rows=[['a',3]]),cli('x','x',rows=[['x',8],['a',4]]),
    cli('--format','jsonl','--theme','dark','--log=debug',tty=False,rows=[['🧊',0],['z\nq',5]]),
    cli('--help','--theme=black'),cli('--format=csv','--format=text','--theme=light','ab'),
    cli('--log','quiet','--help'),cli('--no-color=yes'),cli('--bad=2','--log=none'),
    cli('--format','csv','--log=quiet',rows=[['"hey"',-2],['a\nb',4],['',55]]),
    cli('--format','jsonl','--','-h','--','--format',rows=[['-h',9],['--',1],['--format',2]]),
    cli('--theme','dark','--format'),cli('--format=jsonl','missing','--log=debug'),
    cli('x','--theme=light','--log=debug','x'),cli('-'),cli('--log=',tty=False),
    cli('--','',rows=[['',3],['a',7]])
])

register('CL2',[
    [['label','  zip  go ',4],['date','2024-02-29T23:58Z',4]],
    [['money','-0.005','USD'],['bytes',1536,'IEC'],['bytes',1000,'SI']],
    [['bytes',999951,'SI'],['bytes',999949,'SI'],['bytes',1048575,'IEC']],
    [['money','10.015','CNY'],['money','-2.5','JPY'],['money','1e2','USD']],
    [['date','2023-02-29T01:01Z',0],['date','2025-1-01T00:00Z',12]],
    [['label',' a b ',0],['label','a b',1],['unknown','',0]],
    [['label','   A\tB  ',4]],[['date','2000-02-29T00:00Z',0],['bytes',0,'SI']],
    [['money','+99999.995','CNY'],['money','-99999.985','USD']],
    [['bytes',1250,'SI'],['bytes',1350,'SI'],['bytes',1023,'IEC']],
    [['date','0001-01-01T00:01Z',-2],['date','9999-12-31T23:59Z',1]],
    [['date','2026-01-01T01:01Z',-840],['date','2000-02-28T22:10Z',840]],
    [['bytes',10**15,'SI'],['bytes',10**15,'IEC']],
    [['label','左 \u3000 🪐  右',3],['label','ßA👩\u200d💻',4],['label','abc',-1]],
    [['money',s,'USD'] for s in ('-.5','+0.0','-0.0001','2.',' 2','x','-5.345','1\n')],
    [['bytes',n,'SI'] for n in (999949,999950,999951,999950000,999949999,999999999)],
    [['date','1900-02-29T00:00Z',0],['date','2024-12-31T24:00Z',0],['date','2022-05-09T00:00Z',841]],
    [['bytes',-1,'SI'],['bytes',9,'si'],['bytes',1024,'IEC'],['label','',0]],
    [['money','-123456789123456.505','USD'],['money','-0.5','JPY'],['money','2.50','EUR']],
    [['label','中\t文   abc',7],['label','a   b',3],['label',' \n',1]],
    [['bytes',n,'IEC'] for n in (1024**2-52,1024**2-51,1024**3-1)],
    [['date','2020-03-01T00:00Z',-1],['date','0001-01-02T00:00Z',0]]
])

def cfg(profiles,targets):
    return dict(profiles={k:dict(parents=list(a),values=b) for k,(a,b) in profiles.items()}, targets=list(targets))
D={'$delete':True}
a=('',{'x':{'a':1,'b':2},'l':[1,2]})
b=('a',{'x':{'b':3}})
c=('a',{'x':{'a':D}})
register('CH1',[
    cfg({'a':a,'b':b},'b'),cfg({'x':('y',{}),'y':('x',{})},'xz'),
    cfg({'a':a,'b':b,'c':c,'d':('bc',{})},'dca'),
    cfg({'a':a,'b':('a',{'l':None,'x':{'b':D}})},'bab'),
    cfg({'a':('b',{}),'b':('c',{}),'c':('b',{})},'ab'),
    cfg({'x':('z',{}),'y':('x',{})},'yx'),
    cfg({'a':a},'a'),cfg({'r':('',{'zero':0,'none':None,'list':[]})},'r'),
    cfg({'a':a,'c':c,'r':('ac',{})},'rca'),
    cfg({'a':a,'b':('a',{'x':'drop'}),'c':('b',{'x':{'z':D}})},'cba'),
    cfg({'a':('a',{})},'aa'),
    cfg({'a':('xb',{}),'b':('a',{})},'ab'),
    cfg({'a':('bc',{}),'b':('cx',{}),'c':('b',{})},'abc'),
    cfg({'a':a,'b':b,'c':c,'d':('cb',{'x':{'b':D}})},'dbdc'),
    cfg({'a':a,'b':('a',{'x':{'a':{'$delete':1},'b':{'$delete':True,'k':0}}})},'ba'),
    cfg({'a':('',{'v':[D,1],'nil':None}),'b':('a',{'nil':{'foo':D},'v':[]})},'ba'),
    cfg({'a':a,'b':('aa',{'x':D}),'r':('ba',{'k':1})},'braa'),
    cfg({'a':a,'b':('c',{}),'c':('x',{}),'d':('ab',{})},'dcba'),
    {'profiles':{'a':{},'b':{'parents':['a']},'c':{'values':{'b':False}}},'targets':['b','a','c']},
    cfg({'a':a,'b':('a',{'x':{}}),'c':('ab',{'l':[None]})},'bca'),
    cfg({'a':a,'b':('a',{'x':{'b':D}}),'c':('b',{'x':{'z':0}}),'d':('abc',{})},'dbca'),
    cfg({'a':('b',{}),'b':('c',{}),'c':('d',{}),'d':('c',{})},'acdab')
])

def events(s):
    op={'o':'open','p':'pay','r':'return','c':'cancel','x':'other'}
    return [[v.split(':')[1] if ':' in v else str(i), v[0],op[v[1]],int(v[2:].split(':')[0])]
             for i,v in enumerate(s.split())]
register('CH2',[events(s) for s in [
    'ao10 ap4 ar2','ap5:j ao5 ap5:j ac0','ao10 ap7 ar4 ap5 ap3 ar6 ac0',
    'zo4 ao1 ap1 zp4 zr2 ar1 ac0','ao0:q bo6 bo9:q bc0 bp1','ao6 ap6 ar6 ac0 ao5',
    'ao5','ao3 ap3','ao4 ao4 ap0 ap4 ac1','bo9:x ap1:x ao8 ap5 ar6 ac0',
    'ao8 ap4 ar4 ap4 ar4 ac0','ao3 ap3 ar2 ap1 ar1 ac0','ao10 ap4 ar4 ap3 ar0',
    'ao6 ax0 ac0 ac0','ao2:X bo3:X bp1 ap3 ap2','ao10 ap9 ar2 ar6 ar2',
    'ao2 ap1 ac0 ar1 ac1 ac0 ap1','bo2 ao3 ap1:x bp1:x bp2 br2',
    'ao1 ap1:V ar1:V ac0','bo9 bp3 br3 ap0 ao1 bp5 ac0',
    'ap4:K ao5 ap4:K ap1 ar-1 ar1 ac0','zo4 zo-1 ao2 zp1 ap2 zr1 ar2 ac0 zc0'
]])
