"""Send candidate and inputs only into a fresh offline Linux namespace."""
from pathlib import Path
import os
import json
import subprocess
import sys

WORKER = Path(__file__).with_name('worker.py')
BOOT = "import sys,json;exec(json.loads(sys.stdin.buffer.readline()))"


def command():
    cmd = ['/usr/bin/timeout', '-k', '1', '9', '/usr/bin/prlimit',
           '--as=268435456', '--cpu=5', '--fsize=1048576', '--nofile=64', '--',
           '/usr/bin/bwrap', '--unshare-all', '--die-with-parent', '--new-session',
           '--cap-drop', 'ALL', '--clearenv', '--ro-bind', '/usr', '/usr',
           '--symlink', 'usr/lib', '/lib', '--symlink', 'usr/lib64', '/lib64',
           '--symlink', 'usr/bin', '/bin', '--proc', '/proc', '--dev', '/dev',
           '--size', '16777216', '--tmpfs', '/tmp', '--chdir', '/tmp',
           '/usr/bin/python3', '-I', '-B', '-S', '-c', BOOT]
    if sys.platform == 'win32':
        return ['wsl.exe', '-d', os.getenv('APL_WSL', 'Ubuntu'), '--exec'] + cmd
    if sys.platform.startswith('linux'):
        return cmd
    raise RuntimeError('Linux with Bubblewrap, or WSL Ubuntu, is required')


def execute(source, inputs, db=False):
    data = json.dumps(WORKER.read_text(encoding='utf-8')) + '\n' + json.dumps(
        {'source': source, 'inputs': inputs, 'db': db}) + '\n'
    # Never send a model completion to the OS shell or run it via host Python.
    safe_env = {k:v for k,v in os.environ.items() if k.upper() in
                ('PATH','SYSTEMROOT','TEMP','TMP','HOME','USERPROFILE','LOCALAPPDATA','WINDIR','LANG')}
    def failure(cause):
        return [{'error':cause} for _ in inputs]
    try:
        p = subprocess.run(command(), input=data.encode('ascii'), capture_output=True,
                           timeout=25, env=safe_env, check=False)
    except subprocess.TimeoutExpired:
        return failure('SandboxTimeout')
    if p.returncode in (124, 137, 152, -9, -24):
        return failure('ResourceLimit')
    if p.returncode:
        raise RuntimeError('worker failed with exit %s, check Linux dependencies' % p.returncode)
    try:
        rows = json.loads(p.stdout)
        if not isinstance(rows,list) or len(rows) != len(inputs) or any(
                type(x) is not dict or set(x) not in ({'error'},{'value'}) for x in rows):
            raise ValueError()
        return rows
    except (ValueError, UnicodeError):
        return failure('InvalidResult')


if __name__ == '__main__':
    sample = execute('import os,sys,sqlite3\n'
                     'def solve(x):return [x+1, bool(os.getenv("DEEPSEEK_API_KEY")),'
                     'os.path.exists("/mnt/c"),sys.version.split()[0],sqlite3.sqlite_version]', [10])
    assert sample[0]['value'][:3] == [11,False,False], sample
    print('worker health', sample)
