import unittest,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'research'))
import blue_contact_research_v16 as v

def bars(rows):
    return [dict(date=f'{i:03}',o=o,h=h,l=l,c=c) for i,(o,h,l,c) in enumerate(rows)]
class ContactTests(unittest.TestCase):
    def test_blue_shift_causal(self):
        z=bars([(10,12,9,11)]*60)
        b=v.projected_blue(z);z[-1].update(o=20,h=30,l=20,c=25)
        self.assertEqual(b,v.projected_blue(z));self.assertIsNone(b[49]);self.assertIsNotNone(b[50])
    def test_cross_not_already_above(self):
        z=bars([(10,12,9,11),(10,12,9,12)])
        self.assertFalse(v.is_cross(z,[10,10],1));self.assertTrue(v.is_cross(z,[11,11],1))
    def test_hold_and_reclaim(self):
        z=bars([(10,12,9,11),(11,13,10,12),(12,14,10,13)])
        self.assertEqual(v.touch(z,[10,11,11],0,2,8,'close'),(1,'HOLD'))
        z[1]['c']=10
        self.assertEqual(v.touch(z,[10,11,11],0,2,8,'close'),(2,'RECLAIM'))
    def test_stop_precedence(self):
        z=bars([(10,12,9,11),(11,13,7,12)])
        self.assertEqual(v.touch(z,[10,11],0,1,8,'intraday'),(None,'STRUCTURE_BROKEN'))
        self.assertEqual(v.touch(z,[10,11],0,1,8,'close'),(1,'HOLD'))
    def test_exact_boundary_and_no_retry(self):
        z=bars([(95,101,94,100),(105,110,104,109),(100,111,99,110)])
        r=v.add_result(z,0,2,90,2,110,'HORIZON_CLOSE_MARK',100,True)
        self.assertEqual(r['status'],'GAP_BLOCKED');self.assertEqual(r['proposed_date'],'001')
    def test_confirm_requires_high_and_hold_low(self):
        z=bars([(10,12,9,11),(11,13,10,12),(12,14,10,14)])
        self.assertEqual(v.confirm(z,[10,11,11],1,2,8,'close'),(2,'CONFIRMED'))
        z[2]['l']=9
        self.assertEqual(v.confirm(z,[10,11,11],1,2,8,'close'),(None,'CONTACT_INVALIDATED'))
    def test_after_exit_and_terminal(self):
        z=bars([(10,12,9,11),(11,13,10,12),(12,14,11,14)])
        self.assertEqual(v.add_result(z,1,2,9,2,12,'NEXT_OPEN',10)['status'],'STRUCTURE_OR_EXIT_BLOCKED')
        self.assertEqual(v.add_result(z,2,2,9,2,12,'HORIZON_CLOSE_MARK',10)['status'],'NO_NEXT_OPEN_IN_HORIZON')
if __name__=='__main__':unittest.main()
