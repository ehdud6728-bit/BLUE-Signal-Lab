import sys
from pathlib import Path
import unittest
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from BLUE_wave_r8_evaluate import outcome_flags

class TestR8OutcomeFlags(unittest.TestCase):
    def test_inclusive_boundaries(self):
        cases = [
            ((83000,90000,74700,84500),(False,True)),
            ((10000,11500,9000,10001),(True,True)),
            ((10000,11499,9001,10001),(False,False)),
            ((10000,11501,8999,10000),(False,True)),
            ((44500,47000,40050,41350),(False,True)),
            ((23500,24000,21150,21600),(False,True)),
        ]
        for args, expected in cases:
            with self.subTest(args=args):
                self.assertEqual(outcome_flags(*args), expected)
