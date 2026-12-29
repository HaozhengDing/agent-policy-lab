from collections import defaultdict

def solve(dbs):
    result={}
    for name,db in dbs.items():
        net=defaultdict(int)
        orders=defaultdict(list)
        for _,customer,day,value,state in db.execute("select * from orders order by day,id"):
            if customer is None or state not in ('paid','return'):continue
            net[customer]+=(value or 0)*(1 if state=='paid' else -1)
            if state=='paid' and value is not None:
                orders[customer].append([day,value])
        top=[[key,n] for key,n in sorted(net.items()) if n==max(net.values())]
        increase=[]
        for key,purchases in sorted(orders.items()):
            for i in range(1,len(purchases)):
                if purchases[i][1]>purchases[i-1][1]:
                    increase.append([key,purchases[i][0],purchases[i][1]-purchases[i-1][1]])
                    break
        result[name]=[top,increase]
    return result
