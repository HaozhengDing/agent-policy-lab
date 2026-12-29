"""Hand-computed independent spot checks. Does not open model candidate files or access a provider."""
import sys
from pathlib import Path
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'pilot'))

from bench import expected, TASKS, CASES, digest
from data_cases import ledger, inventory, event, line, regions, db, row, d1, d3
from cases import cfg, D, cli, events


class OracleTests(unittest.TestCase):
    def compare(self,task,case,answer):
        self.assertEqual(expected(task,[case])[0],answer)

    def test_unique_divided_probes(self):
        self.assertEqual(len(TASKS),8)
        for key, suites in CASES.items():
            self.assertEqual(len(suites['public']),6)
            self.assertEqual(len(suites['hidden']),16)
            self.assertEqual(len(set(digest(v) for vs in suites.values() for v in vs)),22,key)

    def test_csv_flag_order(self):
        self.compare('CL1',cli('--format=csv','--theme','light','--log','debug',
                               '--','-h',rows=[['-h',1],['n',4]]),
                     {'code':0,'out':'name,qty\n-h,1\n','logs':['csv','1'],'theme':'light'})
        self.compare('CL1',cli('--help','--bad=5'),{'code':2,'error':'--bad'})

    def test_exact_rounding(self):
        self.compare('CL2',[['bytes',999950,'SI'],['money','+3000.005','CNY'],
                    ['date','2100-03-01T00:00Z',-1],['label','  中  b ',2]],
                    ['1.0 MB','CNY 3,000.00','2100-02-28','中…'])

    def test_shared_ancestor_and_cycle(self):
        self.compare('CH1',cfg({'a':('',{'x':2}),'b':('a',{'x':D}),'c':('ab',{}),
                   'd':('e',{}),'e':('e',{})},'cbda'),
                   [{'ok':{'x':2}},{'ok':{}},{'error':'cycle','path':['e','e']},{'ok':{'x':2}}])

    def test_idempotent_error_and_partial_payment(self):
        self.compare('CH2',events('ap5:x ao7 ap5:x ap3 ar2 ap6'),
                     {'ledger':[['a','partial_returned',1,4]],'errors':[0,5],'net':1})

    def test_money_per_line_in_signed_units(self):
        self.compare('DL1',regions([],[],[line('m',q=1,m='0.005',unit='box'),
                     line('s',q=-1,m='0.015')]),
                     [['East',0,0,0],['Half',0,0,0],['Mid',2,11,-1],['West',0,0,0]])

    def test_sql_four_independent_connections(self):
        self.compare('DL2',db([row(5,'y',7),row(2,'y',2),row(1,'x',9),row(3,'y',None)]),
                     {'south':[[['x',9],['y',9]],[['y','2026-06-14',5]]],
                      'east':[[],[]],'west':[[],[]],'north':[[],[]]})

    def test_rate_missing_pay_but_valid_refund(self):
        self.compare('DH1',ledger(r=[['q',1,'p',d3,1,False],['r',2,'p',d1,1,False]],
                     fx=[['USD',d3,'7.5']]),{'months':[['2024-03',0,8,-8]],'missing':['P:p','R:r']})

    def test_tie_order_and_late_revision(self):
        self.compare('DH2',inventory(event('a',t=15,n=8),event('z',t=15,op='sale',src='B',n=9),
                     event('j',t=19),event('j',t=21,v=2)),
                     {'stock':[['A',0],['B',0],['C',0]],'issues':[]})


if __name__=='__main__':
    unittest.main()
