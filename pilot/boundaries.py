"""Post-study counterexamples. Do not mix these checks with P02 grades."""
from pathlib import Path
import json
import sys
from bench import CASES, check, compact, digest, expected, execute
from data_cases import db, row

ROOT = Path(__file__).resolve().parents[1]
N = 2**62
DAY = '2026-06-14'


def answer(lead, increases=None, region='south'):
    result = {key: [[], []] for key in db()}
    result[region] = [lead, increases or []]
    return result


# The two paid rows fit individually. After the refund the net also fits.
PUBLIC = db([row(1, 'Solo', N), row(2, 'Solo', N), row(3, 'Solo', N, 'return')])
PUBLIC_TRUTH = answer([['Solo', N]])
# Independent arithmetic. Keep integers as Python ints all the way through JSON
# serialization. Never round diagnostics or totals through JavaScript Number.
EXTRA = [
    (db([row(1, 'z', N + 3), row(2, 'z', N + 4), row(3, 'z', N - 1, 'return')]),
     answer([['z', N + 8]], [['z', DAY, 1]])),
    (db([row(1, 'a', N + 1, 'return'), row(2, 'a', N + 2, 'return'), row(3, 'a', N)]),
     answer([['a', -N - 3]])),
    (db([row(1, 'b', N + 2), row(2, 'a', N + 1), row(3, 'c', N + 2)]),
     answer([['b', N + 2], ['c', N + 2]])),
    (db([], [row(4, 'x', N + 7), row(3, 'x', None), row(2, 'x', N), row(1, 'x', N, 'return')]),
     answer([['x', N + 7]], [['x', DAY, 7]], 'west')),
    (db([row(1, '李', N), row(2, '李', N + 1), row(3, '李', N + 3)]),
     answer([['李', 3 * N + 4]], [['李', DAY, 1]])),
]


def formatting_audit():
    # The historical reference remains frozen. Apply a contract guard before
    # using it on new input. For the 22 original cases this should be a no-op.
    def guarded(probe):
        safe = list(probe)
        for i, (op, x, _) in enumerate(probe):
            if ((op == 'money' and sum('0' <= c <= '9' for c in x) > 18)
                    or (op == 'bytes' and x > 10**15)
                    or (op == 'date' and not x.isascii())):
                safe[i] = ['unknown', '', 0]
        return expected('CL2', [safe])[0]

    probes = CASES['CL2']['public'] + CASES['CL2']['hidden']
    assert [guarded(p) for p in probes] == expected('CL2', probes)
    new = [['bytes', 10**15 + 1, 'SI'], ['money', '1000000000000000000', 'USD']]
    assert guarded(new) == [None, None]
    old = expected('CL2', [new])[0]
    assert all(x is not None for x in old)
    state = json.loads((ROOT / 'results/p02b/state.json').read_text(encoding='utf8'))
    got = execute(state['jobs']['CL2-S']['source'], [new])[0]
    assert got == {'value': guarded(new)}
    return dict(historicalReference=old, expected=guarded(new), unchanged=len(probes),
                p02bCandidate=got['value'])


def evaluate(action, source):
    if action == 'audit':
        assert expected('DL2', [PUBLIC]) == [PUBLIC_TRUTH]
        assert expected('DL2', [x for x, _ in EXTRA]) == [y for _, y in EXTRA]
        return dict(formatting=formatting_audit(), extraDigest=digest(EXTRA),
                    publicDigest=digest([PUBLIC, PUBLIC_TRUTH]))
    if action == 'check':
        previous = check('DL2', source, 'public', True)
        observed = execute(source, [PUBLIC], True)[0]
        ok = compact(observed) == compact({'value': PUBLIC_TRUTH})
        if not ok:
            previous['failures'].append({'probe': 7, 'input': PUBLIC, 'expected': PUBLIC_TRUTH, **observed})
        return dict(passed=previous['passed'] + [ok], diagnostics=compact(previous['failures']),
                    error=observed.get('error'))
    if action == 'grade':
        frozen = check('DL2', source, 'hidden')['passed']
        extra = execute(source, [x for x, _ in EXTRA], True)
        return dict(original=frozen, extra=[compact(got) == compact({'value': truth})
                    for got, (_, truth) in zip(extra, EXTRA)])
    raise ValueError('Unrecognized action')


if __name__ == '__main__':
    request = json.loads(sys.stdin.buffer.read())
    print(compact(evaluate(request['action'], request.get('source'))))
