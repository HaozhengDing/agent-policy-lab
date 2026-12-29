"""Executed INSIDE Bubblewrap. It never receives reference solutions, grades or paths."""
import contextlib
import copy
import io
import json
import sqlite3
import sys


def databases(bundle):
    handles = {}
    for name, rows in bundle.items():
        db = sqlite3.connect(':memory:')
        db.execute('create table orders(id integer primary key, customer text, day text, amount integer, state text)')
        db.executemany('insert into orders values(?,?,?,?,?)', rows)
        db.commit()
        db.execute('pragma query_only=on')
        handles[name] = db
    return handles


def run(req):
    namespace = {'__name__': 'answer'}
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            exec(compile(req['source'], 'answer.py', 'exec'), namespace)
        solve = namespace['solve']
    except BaseException as error:
        return [{'error': type(error).__name__}] * len(req['inputs'])
    results = []
    for case in req['inputs']:
        dbs = {}
        try:
            arg = copy.deepcopy(case)
            if req['db']:
                arg = dbs = databases(case)
            snapshot = copy.deepcopy(case)
            with contextlib.redirect_stdout(io.StringIO()):
                response = solve(arg)
            if not req['db'] and snapshot != arg:
                results.append({'error': 'InputModified'})
                continue
            frozen = json.dumps(response, allow_nan=False, separators=(',', ':'))
            if len(frozen) > 50000:
                raise ValueError()
            results.append({'value': json.loads(frozen)})
        except BaseException as error:
            results.append({'error': type(error).__name__})
        finally:
            for db in dbs.values():
                db.close()
    return results


if __name__ == '__main__':
    doc = json.loads(sys.stdin.buffer.readline())
    print(json.dumps(run(doc), ensure_ascii=True, allow_nan=False))
