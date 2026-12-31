"""Offline exploratory study C. See TREND_PLAN.md for the locked rules."""
import math
import sys
from array import array
from collections import deque, namedtuple
from pathlib import Path
from statistics import mean, median

from events import combine
from trend_data import DAY, START, END, Source, utc

INITIAL = 5000
Bands = namedtuple('Bands', 'upper lower exit_high exit_low range_sum')
Trade = namedtuple('Trade', 'start end side pnl r reason')
Order = namedtuple('Order', 'time side lots stop risk')


def bands(days):
    """The last day supplied must be yesterday."""
    wide, narrow = combine(days[-55:]), combine(days[-20:])
    total = sum(max(b.h, prev.c) - min(b.l, prev.c)
                for prev, b in zip(days[-21:-1], days[-20:]))
    return Bands(wide.h, wide.l, narrow.h, narrow.l, total)


def grid(symbol, t):
    tick = 10 if symbol == 'BTCUSDT' and t >= START + 45*DAY + 210 else 1
    minimum = 5 if t < START + 670*DAY + 600 else (100 if symbol == 'BTCUSDT' else 20)
    return tick, minimum


def round_tick(value, tick, side):
    return -side * ((-side * value) // tick) * tick


def fill(price, side, tick, slip):
    # Prices in integer cents, charges in bp. Round once against the order.
    return round_tick(price * (10000 + side*slip), tick*10000, side) // 10000


def crossing(prev, close, levels):
    if prev <= levels.upper < close:
        return 1
    if prev >= levels.lower > close:
        return -1
    return 0


class Account:
    def __init__(self, symbol, fee=5, slip=2, delay=1, passive=False):
        self.symbol, self.passive = symbol, passive
        self.fee, self.slip, self.delay = fee/10000, slip, delay
        self.cash = INITIAL
        self.fees = self.funding = self.friction = 0.
        self.side = self.exposure = self.ambiguous = self.rejected = 0
        self.missing = self.payments = 0
        self.order = None
        self.trades = []
        self.curve = array('d')

    def decide(self, t, prev, close, levels):
        if self.passive or self.order:
            return
        if self.side:
            if ((self.side == 1 and close < levels.exit_low)
                    or (self.side == -1 and close > levels.exit_high)):
                self.order = Order(t+self.delay, 0, 0, 0, 0)
            return
        side = crossing(prev, close, levels)
        if not side:
            return
        tick, minimum = grid(self.symbol, t)
        # 2 * mean TR = sum(TR) / 10. Keep sub-cent precision until rounding.
        stop = round_tick(10*close - side*levels.range_sum, 10*tick, -side) // 10
        entry = fill(close, side, tick, self.slip)
        loss = fill(stop, -side, tick, self.slip)
        risk = (side*(entry-loss) + self.fee*(entry+loss)) / 100
        if stop <= 0 or side*(close-stop) <= 0 or risk <= 0 or self.cash <= 0:
            self.rejected += 1
            return
        lots = math.floor(min(.0025*self.cash/risk, .95*self.cash*100/entry)*1000)
        if lots*entry < minimum*100000:
            self.rejected += 1
            return
        self.order = Order(t+self.delay, side, lots, stop, risk*lots/1000)

    def charge(self, ref, price):
        cost = self.fee * self.qty * price / 100
        self.fees += cost
        self.cash -= cost
        self.friction += self.qty * abs(price-ref) / 100

    def enter(self, t, ref, order):
        tick, minimum = grid(self.symbol, t)
        price = fill(ref, order.side, tick, self.slip)
        lots = math.floor(.95*self.cash*100000/price) if self.passive else order.lots
        if not minimum*100000 <= lots*price <= .95*self.cash*100000:
            self.rejected += 1
            return
        self.start, self.before, self.side = t, self.cash, order.side
        self.qty, self.entry = lots/1000, price
        self.stop, self.risk = order.stop, order.risk
        self.charge(ref, price)

    def exit(self, t, ref, reason):
        price = fill(ref, -self.side, grid(self.symbol, t)[0], self.slip)
        self.charge(ref, price)
        self.cash += self.side*self.qty*(price-self.entry)/100
        pnl = self.cash-self.before
        self.trades.append(Trade(self.start, t, self.side, pnl, pnl/self.risk, reason))
        self.side, self.order = 0, None

    def minute(self, t, m):
        p = m.price
        carried = self.side
        if carried and m.funding is not None:
            change = -carried*self.qty*m.funding
            self.cash += change
            self.funding += change
            self.payments += 1
        if self.passive and t == START + 1:
            self.enter(t, p.o, Order(t, 1, 0, None, None))
        if self.order and self.order.time == t:
            order, self.order = self.order, None
            if order.side:
                self.enter(t, p.o, order)
            else:
                gap = self.side*(p.o-self.stop) <= 0
                self.exit(t, p.o, 'stop' if gap else 'channel')
        if self.side and not self.passive:
            hit = p.l <= self.stop if self.side > 0 else p.h >= self.stop
            if hit:
                ref = min(p.o, self.stop) if self.side > 0 else max(p.o, self.stop)
                self.exit(t, ref, 'stop')
        if m.funding is not None and (carried != self.side or
                (self.trades and self.trades[-1].end == t)):
            self.ambiguous += 1
        if not self.side:
            return self.cash
        self.exposure += 1
        if m.mark is None:
            self.missing += 1
            return math.nan
        return self.cash + self.side*self.qty*(m.mark-self.entry/100)

    def step(self, t, block):
        if not self.side and not self.order and not self.passive:
            self.curve.extend([self.cash]*len(block))
            return
        for i, m in enumerate(block):
            self.curve.append(self.minute(t+i, m))


def simulate(source):
    accounts = {name: Account(source.symbol, **kwargs) for name, kwargs in [
        ('base', {}), ('fee', dict(fee=10)), ('slip', dict(slip=4)),
        ('delay', dict(delay=2)), ('hold', dict(passive=True))]}
    days, today = deque(maxlen=55), []
    prev = None
    for t, block in source.blocks():
        if t >= START and t % DAY == 0:
            levels = bands(list(days))
        bar = combine([m.price for m in block])
        today.append(bar)
        if t >= START:
            for account in accounts.values():
                account.step(t, block)
                account.decide(t+len(block), prev, bar.c, levels)
        prev = bar.c
        if len(today) == 6:
            days.append(combine(today))
            today.clear()
    return accounts


def drawdown(curve, initial):
    peak, worst = initial, 0
    for value in curve:
        if math.isfinite(value):
            peak = max(peak, value)
            worst = max(worst, 1-value/peak)
    return 100*worst


def periods(curve, initial):
    q, last = [], initial
    for end in range(DAY, len(curve)+1, DAY):
        if utc(START+end).day == 1 and utc(START+end).month in (1, 4, 7, 10):
            q.append(100*(curve[end-1]/last-1))
            last = curve[end-1]
    return q


def objections(cases):
    # Passing would justify further study only. No branch enables trading.
    reasons = []
    for name in ('base', 'fee', 'slip', 'delay'):
        a = cases[name]
        if a.curve[-1] <= INITIAL:
            reasons.append(name + ' nonpositive marked return')
        if not a.trades or mean(t.r for t in a.trades) <= 0:
            reasons.append(name + ' insufficient closed expectancy')
        if a.ambiguous or a.missing:
            reasons.append(name + ' uncertain execution or marks')
    base = cases['base']
    if base.trades and base.curve[-1]-INITIAL <= max(t.pnl for t in base.trades):
        reasons.append('dependent on best close')
    quarters = periods(base.curve, INITIAL)
    if len(quarters) != 8:
        reasons.append('incomplete quarterly coverage')
    elif median(quarters) <= 0:
        reasons.append('nonpositive median quarter')
    return reasons


def report(name, accounts):
    a = accounts[0]
    capital = INITIAL*len(accounts)
    curve = a.curve if len(accounts) == 1 else array('d', map(sum, zip(*(x.curve for x in accounts))))
    trades = [t for x in accounts for t in x.trades]
    q = periods(curve, capital)
    profit = curve[-1] - capital
    print(name, f'net={profit:.4f} return={100*profit/capital:.4f}% dd={drawdown(curve, capital):.4f}%',
          f'exposure={100*sum(x.exposure for x in accounts)/(len(curve)*len(accounts)):.3f}%',
          f'fees={sum(x.fees for x in accounts):.4f} slip={sum(x.friction for x in accounts):.4f}',
          f'funding={sum(x.funding for x in accounts):.4f} openNet={profit-sum(t.pnl for t in trades):.4f}')
    if trades:
        wins = [t.pnl for t in trades if t.pnl > 0]
        losses = -sum(t.pnl for t in trades if t.pnl < 0)
        print(f'  n={len(trades)} win={100*len(wins)/len(trades):.3f}% '
              f'PF={sum(wins)/losses if losses else math.inf:.4f} R={mean(t.r for t in trades):.5f} '
              f'lessBest={profit-max(t.pnl for t in trades):.4f} medianQ={median(q):.4f}%')
    print('  years', [round(100*(curve[365*DAY-1]/capital-1), 4),
                       round(100*(curve[-1]/curve[365*DAY-1]-1), 4)],
          'quarters', [round(x, 4) for x in q])
    if len(accounts) == 1:
        print('  rejected, ambiguous, unmarked, payments, pending', a.rejected, a.ambiguous,
              a.missing, a.payments, bool(a.order))
        for side in (1, -1):
            group = [t for t in trades if t.side == side]
            print('  side', side, len(group), round(sum(t.pnl for t in group), 4))


def main(cache, fetch):
    cache.mkdir(exist_ok=True, parents=True)
    pair = []
    for symbol in ('BTCUSDT', 'ETHUSDT'):
        src = Source(cache, symbol, fetch)
        cases = simulate(src)
        print(symbol, src.digest.hexdigest(), src.patches, len(src.gaps), src.proxy_marks)
        print('Revised OHLC, inactive minutes', src.revisions, len(src.inactive))
        for name, account in cases.items():
            fills = {t for trade in account.trades for t in (trade.start, trade.end)}
            if account.side:
                fills.add(account.start)
            if fills & src.inactive:
                raise ValueError('Fill in a zero-volume minute')
            if len(account.curve) != END-START:
                raise ValueError('Truncated account')
            report(name, [account])
            if name == 'base':
                for x in account.trades:
                    print(' ', utc(x.start), utc(x.end), x.side, x.reason, round(x.pnl, 4))
        a = cases['base']
        if a.side:
            print('Open at cutoff', utc(a.start), a.side, a.qty, a.entry/100, a.stop/100)
        print('Reasons to stay flat', objections(cases))
        pair.append(a)
        del cases
    report('paired base', pair)


if __name__ == '__main__':
    main(Path(sys.argv[1]), '--fetch' in sys.argv)
