import json
import csv
import io


def solve(p):
    argv=p['argv']
    opts={'format':'text','log':'info','theme':'auto','help':False,'no-color':False}
    choices={'format':('text','csv','jsonl'),'log':('quiet','info','debug'),'theme':('auto','light','dark')}
    args=[]
    i=0
    while i<len(argv):
        word=argv[i]; i+=1
        if word=='--':
            args.extend(argv[i:]);break
        if word in ('-h','--help','--no-color'):
            opts['no-color' if word=='--no-color' else 'help']=True
        elif word.startswith('-'):
            opt,sep,value=word.partition('=')
            key=opt[2:]
            if not opt.startswith('--') or key not in choices:
                return {'code':2,'error':opt}
            if not sep:
                if i==len(argv) or argv[i].startswith('-'):
                    return {'code':2,'error':opt}
                value=argv[i];i+=1
            if value not in choices[key]:
                return {'code':2,'error':opt}
            opts[key]=value
        else: args.append(word)
    if opts['help']:
        return {'code':0,'help':['format','log','theme','help','no-color']}
    fmt=opts['format']
    rows=[x for x in p['rows'] if not args or x[0] in args]
    if fmt=='csv':
        s=io.StringIO(newline='')
        csv.writer(s,lineterminator='\n').writerows([['name','qty']]+rows)
        out=s.getvalue()
    elif fmt=='jsonl':
        out=''.join(json.dumps({'name':n,'qty':q},ensure_ascii=False,separators=(',',':'))+'\n' for n,q in rows)
    else:
        out=''.join(n+'='+str(q)+'\n' for n,q in rows)
    color='none' if opts['no-color'] or not p['tty'] else ('dark' if opts['theme']=='auto' else opts['theme'])
    logs={'quiet':[], 'info':[str(len(rows))], 'debug':[fmt,str(len(rows))]}
    return {'code':0,'out':out,'logs':logs[opts['log']],'theme':color}
