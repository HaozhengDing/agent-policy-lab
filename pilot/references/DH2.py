def solve(p):
    snapshot,end=p['snapshot'],p['end']
    stock=p['stock'].copy()
    events={}
    for row in p['events']:
        key,v=row[:2]
        if key not in events or v>events[key][1]:
            events[key]=row
    problems=[]
    for key,v,t,op,loc,dest,amount,void in sorted(events.values(),key=lambda r:(r[2],r[0])):
        if void or not snapshot<t<=end:continue
        if loc not in stock or op=='move' and (dest==loc or dest not in stock):
            problems.append([key,'site'])
        elif amount<0 or amount==0 and op!='count':
            problems.append([key,'qty'])
        elif op in ('sale','move') and stock[loc]<amount:
            problems.append([key,'short'])
        elif op=='move':
            stock[loc]-=amount
            stock[dest]+=amount
        elif op=='sale':stock[loc]-=amount
        elif op=='count':stock[loc]=amount
        else:stock[loc]+=amount
    return {'stock':[[k,v] for k,v in sorted(stock.items())],'issues':problems}
