"""Reproduce the Phase 2 event study. Python 3.10+, standard library only.
Usage: python3 research/events.py /path/to/archive-cache [--fetch]
Exploratory barrier probes only. No account, tuning or holdout access.
"""
import csv
import hashlib
import io
import sys
import zipfile
from collections import Counter, defaultdict, namedtuple
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from statistics import mean, median
from urllib.request import urlopen

Bar = namedtuple("Bar", "o h l c")
BASE = "https://data.binance.vision/data/futures/um/monthly/klines"
DAY = 96
manifest = hashlib.sha256()


def cents(value):
    price = Decimal(value) * 100
    if price <= 0 or price != int(price):
        raise ValueError(value)
    return int(price)


def load(cache, symbol, year):
    t = int(datetime(year, 1, 1, tzinfo=timezone.utc).timestamp()) * 1000
    bars = []
    for month in range(1, 13):
        name = f"{symbol}-15m-{year}-{month:02}.zip"
        for file in (name, name + ".CHECKSUM"):
            path = cache / file
            if not path.exists() and "--fetch" in sys.argv:
                with urlopen(f"{BASE}/{symbol}/15m/{file}", timeout=45) as response:
                    path.write_bytes(response.read())
        data = (cache / name).read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        if digest != (cache / (name + ".CHECKSUM")).read_text().split()[0]:
            raise ValueError(f"Checksum failed for {name}")
        manifest.update(f"{digest}  {name}\n".encode())
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            with archive.open(name[:-3] + "csv") as src:
                for r in csv.reader(io.TextIOWrapper(src)):
                    if r[0] == "open_time":
                        continue
                    o, h, l, c = map(cents, r[1:5])
                    if (int(r[0]) != t or int(r[6]) != t + 899999
                            or not l <= min(o, c) <= max(o, c) <= h or Decimal(r[5]) < 0):
                        raise ValueError(f"Invalid or missing bar at {t} in {name}")
                    bars.append(Bar(o, h, l, c))
                    t += 900000
    if t != int(datetime(year+1, 1, 1, tzinfo=timezone.utc).timestamp()) * 1000:
        raise ValueError("Partial year")
    return bars


def combine(group):
    return Bar(group[0].o, max(b.h for b in group), min(b.l for b in group), group[-1].c)


def reflect(b, d):
    return b if d == 1 else Bar(-b.o, -b.l, -b.h, -b.c)


def breaks(hours, i):
    band = combine(hours[i-4:i])
    b = hours[i]
    if not band.l <= b.o <= band.h:
        return 0
    return int(b.c > band.h) - int(b.c < band.l)


def directional_move(bars, i):
    end = (i+1)//16*16  # exclusively completed 4h groups
    return bars[end-1].c - bars[end-DAY].o


def geometry(close, stop, target, tick):
    # Integer cents in direction-normalized space. Entry rounds up, exits down.
    def fill(z, side):
        n = z*10000 + side*abs(z)*2
        return -side*((-side*n)//(10000*tick))*tick

    e, s, t = fill(close, 1), fill(stop, -1), fill(target, -1)
    gain = (t-e)*10000 - 5*(abs(e)+abs(t))
    risk = (e-s)*10000 + 5*(abs(e)+abs(s))
    return s < e < t and gain >= risk > 0, e, s, t, gain, risk


def probe(bars, j, d, stop, target, tick, marks):
    # Exploratory path check only, added after the directional study.
    # Keep only signals with a full day available, even for early hits.
    if j + DAY >= len(bars):
        return
    close = bars[j].c*d
    ambiguous = False
    for raw in bars[j+1:j+DAY+1]:
        b = reflect(raw, d)
        if b.o <= stop or b.o >= target:
            exit_level = stop if b.o <= stop else target
            break
        if b.l <= stop or b.h >= target:
            ambiguous = b.l <= stop and b.h >= target
            exit_level = stop if b.l <= stop else target
            break
    else:
        exit_level = b.c
    _, _, _, _, pnl, risk = geometry(close, stop, exit_level, tick)
    optimistic = target if ambiguous else exit_level
    # Compare price changes with the same stop-first order and notional denominator.
    gross_bp = (exit_level-close)*10000/abs(close)
    marks.append(((optimistic-close)/(close-stop), pnl/risk, ambiguous, gross_bp, pnl/abs(close)))


def observe(counts, moves, bars, stage, at, d):
    counts[stage] += 1
    moves[stage].append(d*10000*(bars[at+16].c / bars[at].c - 1))


def screen(bars, j, d, low, target, tick, counts, moves, marks):
    observe(counts, moves, bars, "reclaim", j, d)
    stop = (low//tick-1)*tick
    target = target//tick*tick
    if geometry(d*bars[j].c, stop, target, tick)[0]:
        probe(bars, j, d, stop, target, tick, marks)
        observe(counts, moves, bars, "room", j, d)
        counts["long" if d > 0 else "short"] += 1


def continuation(bars, tick):
    hours = [combine(bars[i:i+4]) for i in range(0, len(bars), 4)]
    bos = {i: breaks(hours, i) for i in range(4, len(hours))}
    counts, moves, marks = Counter(), defaultdict(list), []

    # i is the index of B. k is the last child of C. All stages get full follow-up.
    for i, d in bos.items():
        k = 4*(i+2)-1
        if not d or k+1 < DAY or k+DAY+16 >= len(bars):
            continue
        counts["break"] += 1
        a, b, c = [reflect(h, d) for h in hours[i-1:i+2]]
        if not (b.l <= a.h < c.l <= b.h):
            continue
        counts["gap"] += 1
        if d*directional_move(bars, k) <= 0:
            continue
        observe(counts, moves, bars, "aligned", k, d)
        edge, far, target = a.h, min(a.l, b.l), max(b.h, c.h)
        limit, touched, low = k+DAY, False, far
        for j in range(k+1, limit+1):
            if j > limit or d*directional_move(bars, j) <= 0:
                break
            if j % 4 == 3 and bos[j//4] == -d:
                break
            bar = reflect(bars[j], d)
            if not touched:
                if bar.l > edge:
                    target = max(target, bar.h)
                    continue
                if bar.h < edge:
                    break
                counts["touch"] += 1
                touched, limit = True, min(limit, j+3)
            low = min(low, bar.l)
            if bar.c < far or bar.h >= target:
                break
            if bar.c > edge:
                screen(bars, j, d, low, target, tick, counts, moves, marks)
                break
    return counts, moves, marks


def sweep(bars, tick):
    counts, moves, marks = Counter(), defaultdict(list), []
    for start in range(DAY, len(bars)-DAY-16+1, 16):
        move = directional_move(bars, start-1)
        if not move:
            continue
        d = 1 if move > 0 else -1
        band = reflect(combine(bars[start-16:start]), d)
        counts["blocks"] += 1
        for j in range(start, start+16):
            b = reflect(bars[j], d)
            if b.h >= band.h:
                break
            if b.l >= band.l:
                continue
            counts["breach"] += 1
            if (band.l <= b.o <= band.h and band.l < b.c < band.h
                    and d*directional_move(bars, j) > 0):
                screen(bars, j, d, b.l, band.h, tick, counts, moves, marks)
            break
    return counts, moves, marks


def describe(marks):
    gross, net, both, first_bp, net_bp = zip(*marks)
    print(f"  paths {len(marks)}, collisions {sum(both)}, gross {mean(gross):+.3f}R, "
          f"friction {mean(net):+.3f}R, same order {mean(first_bp):+.2f} / {mean(net_bp):+.2f} bp")


def report(study, inputs):
    print(study.__name__)
    pooled, paths = [], []
    for symbol, year, bars, tick in inputs:
        counts, moves, marks = study(bars, tick)
        pooled.extend(moves["room"])
        paths.extend(marks)
        print(symbol, year, len(bars), dict(counts))
        for stage, values in moves.items():
            if values:
                print(f"  {stage:8} mean {mean(values):+.2f} bp, median {median(values):+.2f} bp")
        if marks:
            describe(marks)
    if pooled:
        print(f"Pooled {len(pooled)}, {sum(x>0 for x in pooled)} positive, mean {mean(pooled):+.3f} bp, median {median(pooled):+.3f} bp")
    if paths:
        describe(paths)


if __name__ == "__main__":
    cache = Path(sys.argv[1])
    cache.mkdir(parents=True, exist_ok=True)
    inputs = [(symbol, year, load(cache, symbol, year), tick)
              for symbol, tick in [("BTCUSDT", 10), ("ETHUSDT", 1)]
              for year in (2022, 2023)]
    report(continuation, inputs)
    report(sweep, inputs)
    print("Source manifest SHA-256", manifest.hexdigest())
