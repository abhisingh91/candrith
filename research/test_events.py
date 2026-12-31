"""Offline regression checks for the event study, using synthetic prices in cents."""
import unittest

from events import Bar, continuation, directional_move, geometry, probe, sweep


class EventStudy(unittest.TestCase):
    def test_parent_boundary(self):
        bars = [Bar(100, 101, 99, 101)] * 112
        bars[111] = Bar(100, 101, 98, 98)
        self.assertEqual(directional_move(bars, 110), 1)
        self.assertEqual(directional_move(bars, 111), -2)

    def test_break_and_first_contact(self):
        bars = [Bar(299000, 302000, 298000, 299500)] * 208
        bars[84:88] = [Bar(299000, 300000, 298000, 299500)] * 4
        bars[88:92] = [Bar(299500, 306000, 298500, 305000)] * 4
        bars[92:96] = [Bar(305000, 308000, 303000, 306000)] * 4
        bars[96] = Bar(306000, 310000, 301000, 303000)
        bars[97] = Bar(303000, 305500, 299000, 300500)
        self.assertEqual(continuation(bars, 1)[0]["long"], 1)
        bars[97] = bars[97]._replace(h=310000)
        self.assertEqual(continuation(bars, 1)[0]["reclaim"], 0)
        bars[91] = bars[91]._replace(c=302000)
        self.assertEqual(continuation(bars, 1)[0]["break"], 0)

    def test_short_sweep_and_double_breach(self):
        bars = [Bar(6195000, 6200000, 6000000, 6150000)] * 208
        bars[96] = Bar(6195000, 6210000, 6170000, 6190000)
        self.assertEqual(sweep(bars, 10)[0]["short"], 1)
        bars[96] = bars[96]._replace(l=6000000)
        self.assertEqual(sweep(bars, 10)[0]["reclaim"], 0)

    def test_adverse_rounding_and_costs(self):
        self.assertEqual(geometry(300500, 297999, 310000, 1),
                         (True, 300561, 297939, 309938, 90717505, 29212500))
        self.assertEqual(geometry(-6190000, -6210010, -6000000, 10),
                         (True, -6188760, -6211260, -6001200, 1814650200, 287000100))
        self.assertFalse(geometry(10000, 9990, 10010, 1)[0])

    def test_same_bar_ambiguity(self):
        bars = [Bar(10000, 10200, 9800, 10000)] * 97
        marks = []
        probe(bars, 0, 1, 9900, 10200, 1, marks)
        gross_r, cost_r, both, gross_bp, net_bp = marks[0]
        self.assertTrue(both)
        self.assertEqual((gross_r, cost_r, gross_bp), (2, -1, -100))
        self.assertLess(net_bp, gross_bp)


if __name__ == "__main__":
    unittest.main()
