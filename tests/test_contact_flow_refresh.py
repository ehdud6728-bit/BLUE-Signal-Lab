import sys,unittest,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from blue_v70_contact_refresh import validate,load,append_verified,recover_row,priority_codes,rank_missing
ROOT=Path(__file__).resolve().parents[1]/'web/public/contact-flow'
class Test(unittest.TestCase):
    def test_original(self):
        m,docs=load(ROOT)
        self.assertEqual(len(m['requested']),20)
        self.assertEqual(sum(len(v['rows']) for v in docs.values()),28620)
        self.assertEqual(sum(v['eligible'] for v in docs.values()),53124)
        for d,v in docs.items():
            self.assertEqual(len(validate(v,d)),len(v['rows']))
    def test_append_and_reject(self):
        _,docs=load(ROOT); d,v=next(iter(docs.items())); original=validate(v,d)
        c=next(f'{i:06d}' for i in range(1,999999) if f'{i:06d}' not in original)
        p=['KOSPI',100,20,2000];q={'individual':-30,'institution':10,'foreign_total':20,'corporation':0}
        r=recover_row(c,p,q,p[1:]);self.assertIsNotNone(r)
        u,n=append_verified(v,[r]);self.assertEqual(n,1)
        self.assertTrue(all(validate(u,d)[k]==x for k,x in original.items()))
        with self.assertRaises(ValueError):append_verified(v,[next(iter(original.values()))])
        self.assertIsNone(recover_row(c,p,None,p[1:]))
        self.assertIsNone(recover_row(c,p,q,[101,20,2000]))
        self.assertIsNone(recover_row(c,p,{**q,'corporation':1},p[1:]))
    def test_priority(self):
        import tempfile
        d='2026-12-30';m={d:{'000001':['KOSPI',100,20,2000],'000002':['KOSPI',100,200,20000],'000003':['KOSPI',100,100,10000]}}
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/'p.json';p.write_text(json.dumps({'schema':'BLUE_CONTACT_FLOW_PRIORITY_V1','end':d,'rows':[{'date':d,'code':'000001','close':100,'source':'SIGNAL'},{'date':d,'code':'000002','close':101,'source':'G80'}]}))
            search,targets,rejected=priority_codes(p,[d],m)
        self.assertEqual(search,{'000001':d});self.assertEqual(targets,[(d,'000001')]);self.assertEqual(rejected,1)
        chosen,lanes=rank_missing({c:[d] for c in m[d]},m,search,{'000003':0},5)
        self.assertEqual(chosen,['000001','000003','000002']);self.assertEqual(list(lanes.values()),['SEARCH','FLOW_RANK','TURNOVER'])
if __name__=='__main__':unittest.main()
