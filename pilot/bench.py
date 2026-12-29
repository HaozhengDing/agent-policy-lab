"""P02 tests. Called by the controller; the candidate receives only inputs in an isolated worker."""
from pathlib import Path
from hashlib import sha256
import json
import sys
import runpy
import copy
import data_cases  # registers the data tasks
from cases import CASES
from specs import SPECS,START
from isolate import execute
from worker import databases

ROOT=Path(__file__).resolve().parent
TASKS=sorted(CASES)
assert set(CASES)==set(SPECS)==set(START) and len(TASKS)==8


def compact(x):
    return json.dumps(x,ensure_ascii=False,separators=(',',':'),sort_keys=True,allow_nan=False)


def digest(x):
    return sha256(compact(x).encode('utf8')).hexdigest()


def ref_path(task):
    if task not in TASKS:raise ValueError('unknown task')
    return ROOT/'references'/(task+'.py')


def expected(task,inputs):
    # Calls only checked-in reference modules, never candidate submissions.
    solve=runpy.run_path(str(ref_path(task)))['solve']
    results=[]
    for case in inputs:
        arg=databases(case) if task=='DL2' else copy.deepcopy(case)
        try:
            results.append(json.loads(compact(solve(arg))))
            assert task=='DL2' or arg==case
        finally:
            if task=='DL2':
                for db in arg.values():db.close()
    return results


def check(task,source,suite,details=False):
    inputs=CASES[task][suite]
    truth=expected(task,inputs)
    got=execute(source,inputs,task=='DL2') if source else [{'error':'NoFile'} for _ in inputs]
    ok=[('value' in item and compact(item['value'])==compact(correct)) for item,correct in zip(got,truth)]
    result={'passed':ok}
    if details and suite=='public':
        result['failures']=[{'probe':i+1,'input':inputs[i],'expected':truth[i],**got[i]}
                            for i,v in enumerate(ok) if not v]
    return result


def packet(task):
    probes=CASES[task]['public']
    truth=expected(task,probes)
    examples='\n'.join(compact({'input':x,'expected':y}) for x,y in zip(probes[:2],truth[:2]))
    prompt=('请修改起始 Python 模块，解决下列任务。交付一个完整、可直接导入的 UTF-8 源文件，只输出代码。'
            '保持入口 solve 的单参数调用约定，可以增加辅助函数。Python 3.14 标准库，禁止文件、进程、网络、'
            '环境和交互式输入输出。输入均符合题面基本类型。一次导入后会多次调用，不得修改入参，'
            '无全局残留。结果按 JSON 结构严格比较，数组顺序和数值类型有意义，对象键序无关。'
            '样例展示验收组中两例，另有四个按同样规范构造的验收探针。\n\n'
            +SPECS[task]+'\n\n起始文件 answer.py\n'+START[task]+'\n\n样例\n'+examples)
    return {'task':task,'prompt':prompt,'checkSetId':digest([probes,truth])}


def manifest():
    package=[packet(t) for t in TASKS]
    return {'packets':package,'suiteHashes':{
        t:digest([CASES[t]['hidden'],expected(t,CASES[t]['hidden'])]) for t in TASKS}}


def calibrate():
    result={}
    for task in TASKS:
        ref=ref_path(task).read_text(encoding='utf8')
        data=CASES[task]
        inputs=data['public']+data['hidden']
        assert not {digest(x) for x in data['public']} & {digest(x) for x in data['hidden']},task
        assert len(set(digest(x) for x in inputs))==len(inputs),task
        truth=expected(task,inputs)
        gold=execute(ref,inputs,task=='DL2')
        base=execute(START[task],inputs,task=='DL2')
        def count(rows):
            return sum(compact(row)==compact({'value':target}) for row,target in zip(rows,truth))
        assert count(gold)==len(inputs),(task,count(gold),[x.get('error') for x in gold])
        assert count(base)<len(inputs),task
        result[task]={'all':len(inputs),'reference':count(gold),'starter':count(base)}
    return result


def main():
    data=json.loads(sys.stdin.buffer.read()) if len(sys.argv)==1 else {'action':sys.argv[1]}
    act=data['action']
    if act=='calibrate':res=calibrate()
    elif act=='manifest':res=manifest()
    elif act=='public':res=check(data['task'],data['source'],'public',True)
    elif act=='grade':res=check(data['task'],data['source'],'hidden')
    else:raise ValueError('unknown action')
    print(compact(res))


if __name__=='__main__':
    main()
