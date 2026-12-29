from decimal import Decimal as D, ROUND_HALF_EVEN
from datetime import datetime, timedelta, timezone
import re


def fixed(value,places):
    num=value.quantize(D(1).scaleb(-places), rounding=ROUND_HALF_EVEN)
    return format(abs(num) if num==0 else num, ',.'+str(places)+'f')


def fmt(item):
    op,x,y=item
    if op=='date':
        if not re.fullmatch(r'\d{4}-\d\d-\d\dT\d\d:\d\dZ',x) or abs(y)>840:
            raise ValueError()
        return (datetime.strptime(x,'%Y-%m-%dT%H:%MZ')+timedelta(minutes=y)).date().isoformat()
    if op=='bytes':
        if type(x) is not int or x<0 or y not in ('SI','IEC'):
            raise ValueError()
        units=['B','kB','MB','GB'] if y=='SI' else ['B','KiB','MiB','GiB']
        step=1000 if y=='SI' else 1024
        v=D(x);i=0
        while i<3 and v.quantize(D('0.1'), rounding=ROUND_HALF_EVEN)>=step:
            i+=1;v/=step
        return (str(x) if i==0 else fixed(v,1))+' '+units[i]
    if op=='money':
        if not re.fullmatch(r'[+-]?[0-9]+(?:\.[0-9]+)?',x):
            raise ValueError()
        return y+' '+fixed(D(x),{'USD':2,'CNY':2,'JPY':0}[y])
    if op=='label':
        if y<0:raise ValueError()
        s=' '.join(x.split())
        if len(s)<=y:return s
        return s[:y-1]+'…' if y else ''
    raise ValueError()


def solve(p):
    result=[]
    for item in p:
        try:result.append(fmt(item))
        except (ValueError,TypeError,KeyError,OverflowError):result.append(None)
    return result
