from datetime import datetime,timedelta
from decimal import Decimal as D, ROUND_HALF_UP


def solve(p):
    results=[]
    for name,offset,rows in sorted(p['regions']):
        latest={}
        for key,v,t,q,m,unit,void in rows:
            if key not in latest or v>latest[key][0]:
                latest[key]=v,t,q,m,unit,void
        n=u=cents=0
        for v,t,q,m,unit,void in latest.values():
            day=datetime.fromisoformat(t)+timedelta(minutes=offset)
            if not void and day.strftime('%Y-%m')==p['month']:
                n+=1
                u+=q*(12 if unit=='box' else 1)
                cents+=int((D(m)*q*100).quantize(D(1),rounding=ROUND_HALF_UP))
        results.append([name,n,u,cents])
    return results
