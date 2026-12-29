def solve(p):
    orders={}
    seen=set()
    errors=[]
    for i,(eid,oid,action,n) in enumerate(p):
        if eid in seen:continue
        seen.add(eid)
        o=orders.get(oid)
        if action=='open':
            if o or n<=0:errors.append(i)
            else:orders[oid]={'total':n,'received':0,'refunded':0,'void':False}
        elif not o or o['void']:errors.append(i)
        elif action=='cancel' and n==0 and o['received']==o['refunded']:
            o['void']=True
        elif action=='pay' and 0<n<=o['total']-o['received']:
            o['received']+=n
        elif action=='return' and 0<n<=o['received']-o['refunded']:
            o['refunded']+=n
        else:errors.append(i)
    ledger=[]
    for oid,o in sorted(orders.items()):
        net=o['received']-o['refunded']
        due=0 if o['void'] else o['total']-o['received']
        if o['void']:status='void'
        elif o['refunded']>0:status='returned' if net==0 else 'partial_returned'
        elif o['received']==0:status='open'
        else:status='paid' if not due else 'partial'
        ledger.append([oid,status,net,due])
    return {'ledger':ledger,'net':sum(x[2] for x in ledger),'errors':errors}
