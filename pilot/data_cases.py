"""Case generation with a fixed seed and explicit boundary conditions."""
from random import Random
from cases import register

def regions(*tables):
    return dict(month="2024-02",regions=[[k,offset,list(rows)] for (k,offset),rows in
        zip([("West",-480),("East",480),("Mid",0),("Half",330)],list(tables)+[[]]*4)])

def line(key='a',v=1,t='2024-02-12T00:00',q=2,m='3.55',unit='piece',void=False):
    return [key,v,t,q,m,unit,void]

jan='2024-01-31T19:00';feb='2024-02-29T21:00';mar='2024-03-01T06:00'
def sales(seed):
    r=Random(seed)
    regions_=[]
    for _ in range(4):
        rows=[line(k,v,r.choice([jan,feb,mar,'2024-02-09T00:00']),r.randint(-4,9),
                   r.choice(['0.005','1.405','20','2.555','1.00']),r.choice(['piece','box']),r.random()<0.18)
              for k in 'abcde' for v in range(1,r.randint(2,5))]
        r.shuffle(rows);regions_.append(rows)
    return regions(*regions_)
register('DL1',[
    regions([line()],[line(t=jan,q=1,m='0.005',unit='box')]),
    regions([],[],[line(v=2,void=True),line()]),
    regions([line(t=mar)],[line(t=feb)],[],[line(t=jan)]),
    regions([line(v=2,t=jan),line()],[line(v=2,q=-1,m='0.005'),line()]),
    regions([],[],[line('x',q=1,m='0.005'),line('y',q=1,m='0.005')]),
    regions([],[],[],[line(q=-2,m='4.22',unit='box')]),
    regions(),regions([],[],[line('q',q=1,m='9.99')]),
    regions([line(t='2024-02-01T07:59'),line('b',t='2024-02-01T08:00')]),
    regions([],[line(t='2024-02-29T15:59'),line('b',t='2024-02-29T16:00')]),
    regions([line('a',3,t=jan),line('a',2,void=True),line('a',1)]),
    regions([line('a')],[line('a',3,void=True)],[line('a',4,unit='box')]),
    regions([],[],[line('k',q=0),line('l',q=-3,m='0.115',unit='box')]),
    regions([],[],[],[line('n',t='2024-01-31T18:30'),line('o',t='2024-02-29T18:30')]),
    *[sales(i) for i in range(8)]
])


def db(*ls):
    return {k:list(t) for k,t in zip(['south','west','north','east'],list(ls)+[[]]*4)}
def row(i,c,n,state='paid',day='2026-06-14'):
    return [i,c,day,n,state]
def shop(seed):
    r=Random(seed)
    areas=[]
    for _ in range(4):
        rows=[row(i,r.choice(['a','乙','Ω','',None,'q']),r.choice([0,1,9,9,12,None]),
                  r.choice(['paid','paid','paid','return','draft']),'2026-01-0'+str(r.randint(1,4))) for i in range(1,38)]
        r.shuffle(rows);areas.append(rows)
    return db(*areas)
register('DL2',[
    db([row(2,'a',7),row(1,'a',3),row(3,'b',10)]),
    db([row(1,'a',4,'return')],[row(1,None,9)]),
    db([row(1,'c',5),row(2,'c',None),row(3,'c',7),row(4,'c',13)]),
    db([],[row(2,'a',21,day='2026-01-01'),row(1,'a',19),row(5,'a',20)]),
    db([row(1,'a',None),row(2,'',0),row(3,'c',100,'draft')]),
    db([],[row(3,'b',1),row(1,'b',8),row(2,'b',3),row(4,'b',2)]),
    db(),db([row(1,'b',0)],[row(9,'b',1)],[row(4,'b',9)],[row(8,'x',30)]),
    db([row(1,'b',2,'return'),row(2,'q',1,'return'),row(3,'a',1,'return')]),
    db([row(3,'a',4),row(1,'a',4),row(5,'a',6),row(4,'a',5)]),
    db([row(1,'',0),row(2,'',None),row(3,'',1),row(4,'ab',1)]),
    db([],[row(1,'b',100),row(2,'b',5,'return'),row(3,'b',99),row(4,'b',102)]),
    db([row(1,'b',None,'paid'),row(2,'a',None,'return'),row(3,'z',0,'draft')]),
    db([row(101,'a',18),row(11,'a',2),row(1,'a',4),row(2,'a',7)]),
    *[shop(i) for i in range(8)]
])


d1='2024-01-01';d2='2024-02-02';d3='2024-03-20'
def ledger(o=None,p=None,r=None,fx=None):
    return dict(orders=[['A',1,'USD',False]] if o is None else o,
                payments=[['p',1,'A',d2,3,False]] if p is None else p,
                refunds=[] if r is None else r,
                rates=[['USD',d3,'7.7'],['USD',d1,'7.5']] if fx is None else fx)
def payments(seed):
    rng=Random(seed)
    orders=[[k,v,rng.choice(['USD','EUR','CNY','GBP']),rng.random()<0.15] for k in 'abcde' for v in [1,2]]
    def flow(keys,parents):
        items=[[k,v,rng.choice(parents),rng.choice([d1,d2,d3]),rng.randint(0,29),rng.random()<0.12]
               for k in keys for v in [1,2,3]]
        rng.shuffle(items);return items
    rng.shuffle(orders)
    return ledger(orders,flow('ijklmnop','abccdez'),flow('rstuvwxy','iiijklmnoq'),
                  [['USD',d3,'7.6'],['EUR',d2,'8.1'],['USD',d1,'7.5']])
register('DH1',[
    ledger(r=[['x',1,'p',d3,2,False]]),
    ledger(fx=[],r=[['k',1,'p',d1,1,False]]),
    ledger(o=[['A',1,'USD',False],['A',2,'CNY',False]],r=[['x',1,'p',d3,1,False]]),
    ledger(p=[['p',2,'A',d3,2,True],['p',1,'A',d2,4,False]],r=[['x',1,'p',d3,1,False]]),
    ledger(fx=[['USD',d3,'7.50']],r=[['r',1,'p',d3,1,False]]),
    ledger(p=[['p',1,'A',d3,2,False],['q',1,'A',d3,4,False]],r=[['x',1,'p',d3,1,False],['y',1,'p',d3,1,False]]),
    ledger([],[],[],[]),ledger(o=[['A',1,'CNY',False]],fx=[]),
    ledger(o=[['A',2,'USD',True],['A',1,'CNY',False]],fx=[]),
    ledger(p=[['p',1,'Z',d3,5,False]],r=[['x',1,'p',d1,1,False]]),
    ledger(p=[['p',1,'A',d1,0,False]],fx=[['USD',d1,'0.3']]),
    ledger(r=[['x',1,'p',d3,1,False],['x',2,'p',d1,3,True],['a',1,'p',d2,1,False]]),
    ledger(fx=[['USD',d2,'1.125']],r=[['x',1,'p',d1,1,False],['a',1,'p',d1,1,False]]),
    ledger(p=[['p',2,'A',d3,4,False],['p',1,'A',d1,8,False]],r=[['x',1,'p',d1,1,False]]),
    *[payments(i) for i in range(8)]
])


def inventory(*rows):
    return dict(snapshot=10,end=20,stock={'A':8,'B':1,'C':0},events=list(rows))
def event(key='a',v=1,t=13,op='move',src='A',dst='B',n=3,void=False):
    return [key,v,t,op,src,dst,n,void]
def movement(seed):
    r=Random(seed)
    rows=[event(k,v,r.randint(9,21),r.choice(['move','sale','in','count']),r.choice('AABCD'),
                r.choice('ABCD'),r.randint(-1,7),r.random()<.1) for k in 'abcdefghijklmnopqrst' for v in (1,2)]
    r.shuffle(rows)
    return inventory(*rows)
register('DH2',[
    inventory(event(),event('b',op='sale',src='B',n=5)),
    inventory(event(t=10),event('b',t=20,op='count',n=0)),
    inventory(event(v=2,t=21),event(),event('b',op='move',dst='A',n=-1)),
    inventory(event('b',t=15,op='sale',src='B'),event('a',t=15)),
    inventory(event(v=1),event(v=2,void=True),event('z',src='C',n=0)),
    inventory(event(op='sale',dst='Z',n=7),event('b',n=2)),
    inventory(),inventory(event(op='in',n=1)),
    inventory(event(t=20),event('b',t=10),event('c',t=21)),
    inventory(event(v=3,t=9),event(v=2),event(v=1)),
    inventory(event(dst='X',n=200),event('b',op='count',src='X',n=-2)),
    inventory(event(src='B',dst='A',n=2),event('b',op='sale',n=8)),
    inventory(event(src='C',n=0),event('b',op='count',n=0),event('c',op='in',n=0)),
    inventory(event('2',op='count',n=1),event('10',n=8),event('3',n=1)),
    *[movement(i) for i in range(8)]
])
