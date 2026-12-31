"""UTC minute inputs for the frozen 2022–23 study. No app dependencies."""
import calendar
import hashlib
import io
import json
import math
import zipfile
from collections import namedtuple
from datetime import datetime, timezone
from urllib.request import urlopen

from events import Bar, cents

DAY = 1440
START = calendar.timegm((2022, 1, 1, 0, 0, 0)) // 60
END = calendar.timegm((2024, 1, 1, 0, 0, 0)) // 60
HISTORY = START - 61 * DAY
MINUTE = 60000
Minute = namedtuple("Minute", "price mark funding")
ARCHIVE = "https://data.binance.vision/data/futures/um"


def utc(t):
    return datetime.fromtimestamp(t * 60, timezone.utc)


class Source:
    def __init__(self, cache, symbol, fetch=False):
        self.cache, self.symbol, self.fetch = cache, symbol, fetch
        self.digest = hashlib.sha256()
        self.patches = []
        self.proxy_marks = 0
        self.gaps = []
        self.inactive = set()
        self.revisions = 0

    def read(self, name, url):
        path = self.cache / name
        if not path.exists() and self.fetch:
            with urlopen(url, timeout=60) as response:
                data = response.read()
            path.write_bytes(data)
        return path.read_bytes()

    def archive(self, kind, date):
        period = 'daily' if len(date) == 10 else 'monthly'
        name = f'{self.symbol}-1m-{date}.zip'
        url = f'{ARCHIVE}/{period}/{kind}/{self.symbol}/1m/{name}'
        local = f'{kind}-{name}'
        data = self.read(local, url)
        expected = self.read(local + '.CHECKSUM', url + '.CHECKSUM').split()[0]
        if hashlib.sha256(data).hexdigest().encode() != expected:
            raise ValueError(f"Checksum failed for {local}")
        self.digest.update(local.encode() + expected)
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            with archive.open(name[:-4] + '.csv') as src:
                for line in src:
                    if not line.startswith(b'open_time,'):
                        yield line.split(b',', 7)

    def month(self, kind, start, end):
        rows = {}
        date = utc(start).strftime('%Y-%m')

        def insert(batch, lo, hi):
            for row in batch:
                t, remainder = divmod(int(row[0]), MINUTE)
                if (remainder or int(row[6]) != (t+1)*MINUTE-1 or
                        not lo <= t < hi or t in rows or not float(row[5]) >= 0):
                    raise ValueError(f'Invalid or duplicate minute in {kind} {date} at {t}')
                if kind == 'klines':
                    o, h, l, c = map(cents, (p.decode() if isinstance(p, bytes) else p
                                             for p in row[1:5]))
                    if float(row[5]) == 0:
                        self.inactive.add(t)
                else:
                    o, h, l, c = map(float, row[1:5])
                if not 0 < l <= min(o, c) <= max(o, c) <= h < math.inf:
                    raise ValueError(f'Bad price at {utc(t)}')
                rows[t] = Bar(o, h, l, c)

        insert(self.archive(kind, date), start, end)
        for day in range(start, end, DAY):
            if day not in rows and all(t not in rows for t in range(day, day+DAY)):
                missing = utc(day).date().isoformat()
                insert(self.archive(kind, missing), day, day+DAY)
                self.patches.append((kind, missing))
        if len(rows) != end-start:
            gaps = [t for t in range(start, end) if t not in rows]
            # These 11 marks are also absent from the daily archives and REST.
            known = [1657630620, 1657631220, *range(1657631700, 1657632120, 60),
                     1657633920, 1657695540]
            if (kind != 'markPriceKlines' or self.symbol != 'ETHUSDT'
                    or gaps != [t//60 for t in known]):
                raise ValueError(f'Incomplete {kind} {date}')
            self.gaps.extend(gaps)
        if kind == 'klines':
            # Check every day with zero-volume contract minutes against REST.
            # A stale archive can also omit trades in both adjoining minutes.
            affected = sorted({t-t%DAY for t in self.inactive if start <= t < end})
            for day in affected:
                url = (f'https://fapi.binance.com/fapi/v1/klines?symbol={self.symbol}'
                       f'&interval=1m&startTime={day*MINUTE}&endTime={(day+DAY)*MINUTE-1}&limit=1500')
                name = f'klines-{self.symbol}-{utc(day).date()}.json'
                batch = json.loads(self.read(name, url))
                if len(batch) != DAY:
                    raise ValueError(f'Partial REST day {name}')
                self.digest.update(json.dumps([r[:7] for r in batch]).encode())
                original = {t: rows.pop(t) for t in range(day, day+DAY)}
                self.inactive.difference_update(original)
                insert(batch, day, day+DAY)
                self.revisions += sum(rows[t] != b for t, b in original.items())
        return rows

    def rates(self):
        rates = {}
        for y in (2022, 2023):
            for m in (1, 7):
                a = calendar.timegm((y, m, 1, 0, 0, 0))*1000
                b = calendar.timegm((y + (m == 7), 7 if m == 1 else 1, 1, 0, 0, 0))*1000
                url = ('https://fapi.binance.com/fapi/v1/fundingRate'
                       f'?symbol={self.symbol}&startTime={a}&endTime={b-1}&limit=1000')
                records = json.loads(self.read(f'{self.symbol}-{y}-{m}.json', url))
                for r in records:
                    ts = int(r['fundingTime'])
                    t = ts // MINUTE
                    mark = float(r.get('markPrice') or 0)
                    rate = float(r['fundingRate'])
                    if (r['symbol'] != self.symbol or not a <= ts < b or t in rates
                            or not math.isfinite(rate) or not 0 <= mark < math.inf):
                        raise ValueError(f'Invalid settlement {ts}')
                    self.digest.update(f'{ts} {rate} {mark}\n'.encode())
                    rates[t] = (rate, mark)
                    self.proxy_marks += int(not mark)
        # Coverage assertion specific to these archives, never a schedule for trading.
        if rates.keys() != set(range(START, END, 480)):
            raise ValueError('Unexpected settlement coverage, investigate before running')
        return rates

    def blocks(self):
        rates = self.rates()
        start = HISTORY
        while start < END:
            d = utc(start)
            end = start + calendar.monthrange(d.year, d.month)[1]*DAY
            prices = self.month('klines', start, end)
            marks = self.month('markPriceKlines', start, end) if start >= START else {}
            for t in range(start, end, 240):
                block = []
                for i in range(t, t+240):
                    mark = marks.get(i)
                    funding = None
                    if i in rates:
                        rate, price = rates[i]
                        funding = rate * (price or mark.o)
                    block.append(Minute(prices[i], mark.c if mark else None, funding))
                yield t, block
            start = end
