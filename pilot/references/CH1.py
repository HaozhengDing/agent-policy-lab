from copy import deepcopy


def merge(base,patch):
    dest=deepcopy(base) if isinstance(base,dict) else {}
    for k,v in patch.items():
        if v=={'$delete':True} and isinstance(v,dict) and v['$delete'] is True:
            dest.pop(k,None)
        elif isinstance(v,dict):
            dest[k]=merge(dest.get(k),v)
        else:
            dest[k]=deepcopy(v)
    return dest


def solve(p):
    profiles=p['profiles']
    def build(key,path):
        if key in path:
            raise ValueError({'error':'cycle','path':path[path.index(key):]+[key]})
        if key not in profiles:
            raise ValueError({'error':'missing','path':path+[key]})
        node=profiles[key]
        out={}
        for parent in node.get('parents',[]):
            out=merge(out,build(parent,path+[key]))
        return merge(out,node.get('values',{}))
    results=[]
    for key in p['targets']:
        try:results.append({'ok':build(key,[])})
        except ValueError as err:results.append(err.args[0])
    return results
