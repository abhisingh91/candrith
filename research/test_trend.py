"""Synthetic fixtures only. Prices in cents, marks and balances in USDT."""
import math
import unittest

from events import Bar
from trend import Account, Bands, bands, crossing, drawdown, fill, grid, objections, simulate
from trend_data import DAY, START, Minute, utc

LEVELS = Bands(9950, 9050, 9800, 9200, 10000)
FLAT = Minute(Bar(10000, 10000, 10000, 10000), 100, None)


class TrendStudy(unittest.TestCase):
    def test_channels_and_equality(self):
        prices = [Bar(9500, 9800, 9200, 9500)] * 55
        prices[0] = Bar(9500, 9950, 9050, 9500)
        b = bands(prices)
        self.assertEqual(b, LEVELS._replace(range_sum=12000))
        self.assertEqual(crossing(9940, 9950, b), 0)
        self.assertEqual(crossing(9950, 9951, b), 1)
        self.assertEqual(crossing(9951, 9960, b), 0)
        self.assertEqual(crossing(9050, 9049, b), -1)
        prices[-1] = Bar(10500, 10600, 10400, 10500)
        self.assertEqual(bands(prices).range_sum, 19*600 + 1100)

    def test_last_four_hour_break_uses_prior_days(self):
        # A last-block break would disappear if the day were incorporated early.
        class Tape:
            symbol = 'ETHUSDT'

            def blocks(self):
                for t in range(START-55*DAY, START+DAY, 240):
                    m = FLAT._replace(price=Bar(9500, 9800, 9200, 9500))
                    yield t, [FLAT if t == START+DAY-240 else m]*240
                yield START+DAY, [FLAT]*240
        cases = simulate(Tape())
        self.assertEqual(cases['base'].start, START+DAY+1)
        self.assertEqual(cases['delay'].start, START+DAY+2)
        self.assertIn('base insufficient closed expectancy', objections(cases))

    def test_reject_below_minimum(self):
        a = Account('BTCUSDT')
        a.decide(START+700*DAY, 9900, 10000, LEVELS._replace(range_sum=80000))
        self.assertIsNone(a.order)
        self.assertEqual(a.rejected, 1)

    def test_price_grids_and_adverse_rounding(self):
        t = START + 45*DAY + 210
        self.assertEqual(utc(t).isoformat(), '2022-02-15T03:30:00+00:00')
        self.assertEqual(grid('BTCUSDT', t-1), (1, 5))
        self.assertEqual(grid('BTCUSDT', t), (10, 5))
        u = START + 670*DAY + 600
        self.assertEqual(utc(u).isoformat(), '2023-11-02T10:00:00+00:00')
        self.assertEqual(grid('ETHUSDT', u), (1, 20))
        self.assertEqual(grid('BTCUSDT', u), (10, 100))
        self.assertEqual(fill(10000, 1, 10, 2), 10010)
        self.assertEqual(fill(10000, -1, 10, 2), 9990)

    def test_delay_risk_and_gap_through_stop(self):
        a = Account('ETHUSDT')
        a.decide(START, 9900, 10000, LEVELS)
        self.assertEqual(a.order.stop, 9000)
        self.assertEqual(a.order.lots, 1233)
        self.assertLessEqual(a.order.risk, 12.50)
        self.assertEqual(a.minute(START, FLAT), 5000)
        gap = FLAT._replace(price=Bar(8000, 8100, 7900, 8000))
        a.minute(START+1, gap)
        self.assertEqual(len(a.trades), 1)
        self.assertAlmostEqual(a.trades[0].pnl, -1.233*(.04 + .08))
        self.assertEqual(a.side, 0)

    def test_short_funding_and_stop_preempts_delayed_exit(self):
        a = Account('ETHUSDT')
        a.decide(START, 9200, 9000, LEVELS)
        m = Minute(Bar(9000, 9100, 8950, 9050), 90, None)
        a.minute(START+1, m)
        a.minute(START+2, m._replace(funding=.01))
        self.assertAlmostEqual(a.funding, a.qty*.01)
        a.decide(START+240, 9000, 9800, LEVELS)
        self.assertIsNone(a.order)
        a.decide(START+480, 9800, 9900, LEVELS)
        self.assertEqual(a.order.time, START+481)
        a.minute(START+480, FLAT._replace(price=Bar(10100, 10200, 10000, 10100)))
        self.assertEqual(a.trades[0].reason, 'stop')
        self.assertIsNone(a.order)
        self.assertAlmostEqual(a.trades[0].pnl, a.qty*(89.98-101.03+.01)-a.fees)
        self.assertEqual(a.minute(START+481, FLAT), a.cash)

    def test_missing_mark_does_not_close_or_hide_a_stop(self):
        a = Account('ETHUSDT')
        a.decide(START, 9900, 10000, LEVELS)
        self.assertTrue(math.isnan(a.minute(START+1, FLAT._replace(mark=None))))
        a.minute(START+2, Minute(Bar(9500, 9550, 9000, 9050), None, .01))
        self.assertEqual((a.missing, a.ambiguous, a.payments, a.side), (1, 1, 1, 0))
        self.assertAlmostEqual(a.funding, -a.qty*.01)
        self.assertAlmostEqual(drawdown([110, math.nan, 88], 100), 20)

    def test_delay_and_exit_at_open_precede_later_extremes(self):
        a = Account('ETHUSDT', delay=2)
        a.decide(START, 9900, 10000, LEVELS)
        a.step(START, [FLAT]*3)
        self.assertEqual(a.start, START+2)
        a.decide(START+240, 10000, 9100, LEVELS)
        a.step(START+240, [FLAT, FLAT, FLAT._replace(price=Bar(9400, 9550, 8800, 9200))])
        self.assertEqual(a.trades[0].reason, 'channel')
        self.assertAlmostEqual(a.trades[0].pnl, a.qty*(93.98-100.02)-a.fees)


if __name__ == '__main__':
    unittest.main()
