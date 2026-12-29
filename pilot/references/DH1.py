from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP


def solve(p):
    def versions(rows):
        current={}
        for key,version,*item in rows:
            if key not in current or current[key][0]<version:
                current[key]=[version,*item]
        return {k:v[1:] for k,v in current.items() if v[-1] is not True}
    orders=versions(p['orders'])
    payments=versions(p['payments'])
    refunds=versions(p['refunds'])
    months=defaultdict(lambda:[0,0])
    problems=[]
    def record(table,key,day,currency,amount):
        rates=[(t,v) for cur,t,v in p['rates'] if cur==currency and t<=day]
        if currency!='CNY' and not rates:
            problems.append(table+':'+key)
            return
        rate=Decimal(1) if currency=='CNY' else Decimal(max(rates)[1])
        n=int((Decimal(amount)*rate).quantize(Decimal('1'),rounding=ROUND_HALF_UP))
        months[day[:7]][int(table=='R')]+=n
    for key,(oid,day,amt,_) in payments.items():
        if oid in orders:
            record('P',key,day,orders[oid][0],amt)
    for key,(pid,day,amt,_) in refunds.items():
        if pid in payments and payments[pid][0] in orders:
            record('R',key,day,orders[payments[pid][0]][0],amt)
    return {'months':[[k,a,b,a-b] for k,(a,b) in sorted(months.items())],
            'missing':sorted(problems)}
