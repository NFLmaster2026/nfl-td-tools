"""Record bet365 NFL prices from Odds-API.io.

Runs on a timer (GitHub Actions). Each run fetches every upcoming NFL game that
bet365 has priced and appends a row to data/prices/changes_<season>.csv for every
price that is new or has changed since the last run. The first row for a price is
the moment we first saw it, so the file shows each price from release to kick-off.
"""
import csv, json, os, sys, time, urllib.request, urllib.parse
from datetime import datetime, timezone, timedelta

KEY = os.environ.get('ODDS_API_KEY', '').strip()
BASE = 'https://api.odds-api.io/v3/'
BOOK = 'Bet365'
SAFE_LEFT = 2500  # never run if fewer than this many requests are left in the hour
KEEP = {'ML', 'Spread', 'Totals', 'Player Props', 'Player Tackles'}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATE = os.path.join(ROOT, 'data', 'prices', 'latest.json')
FIELDS = ['seen_utc', 'event_id', 'kickoff_utc', 'home', 'away', 'market', 'label', 'line', 'price', 'under', 'extra']


def get(path, **params):
    params['apiKey'] = KEY
    url = BASE + path + '?' + urllib.parse.urlencode(params, safe=',')
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'nfl-td-tools'}), timeout=60) as r:
                for h, v in r.headers.items():
                    if 'remaining' in h.lower():
                        try:
                            if int(float(v)) < SAFE_LEFT:
                                print(f'Only {v} requests left this hour, so skipping this run to leave them for the football tool'); sys.exit(0)
                        except ValueError:
                            pass
                return json.loads(r.read().decode())
        except SystemExit:
            raise
        except Exception as e:  # retry transient errors
            err = e
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(f'{path} failed: {err}')


def rows_for(ev, seen):
    out = []
    for m in (ev.get('bookmakers') or {}).get(BOOK) or []:
        name = m.get('name')
        if name not in KEEP:
            continue
        for o in m.get('odds') or []:
            label = str(o.get('label', ''))
            line = '' if o.get('hdp') is None else str(o.get('hdp'))
            price = o.get('over', o.get('home', ''))
            under = o.get('under', o.get('away', ''))
            extra = {k: v for k, v in o.items() if k not in ('label', 'hdp', 'over', 'under', 'home', 'away')}
            out.append({'seen_utc': seen, 'event_id': ev['id'], 'kickoff_utc': ev.get('date', ''),
                        'home': ev.get('home', ''), 'away': ev.get('away', ''), 'market': name, 'label': label,
                        'line': line, 'price': price, 'under': under, 'extra': json.dumps(extra, separators=(',', ':')) if extra else ''})
    return out


def season_of(dt):
    return dt.year if dt.month >= 3 else dt.year - 1


def main():
    if not KEY:
        sys.exit('ODDS_API_KEY secret is missing')
    now = datetime.now(timezone.utc)
    seen = now.strftime('%Y-%m-%dT%H:%M:%SZ')
    events = get('events', sport='american-football', league='usa-nfl', status='pending')
    soon = [e for e in events if e.get('date') and now - timedelta(hours=1) < datetime.fromisoformat(e['date'].replace('Z', '+00:00')) < now + timedelta(days=12)]
    rows = []
    for i in range(0, len(soon), 10):
        batch = soon[i:i + 10]
        res = get('odds/multi', eventIds=','.join(str(e['id']) for e in batch), bookmakers=BOOK)
        for ev in res if isinstance(res, list) else [res]:
            rows += rows_for(ev, seen)
    os.makedirs(os.path.dirname(STATE), exist_ok=True)
    state = json.load(open(STATE)) if os.path.exists(STATE) else {}
    changed = []
    for r in rows:
        k = f"{r['event_id']}|{r['market']}|{r['label']}|{r['line']}"
        v = f"{r['price']}|{r['under']}|{r['extra']}"
        if state.get(k) != v:
            state[k] = v
            changed.append(r)
    # forget games that kicked off over 3 days ago so the state file stays small
    live_ids = {str(e['id']) for e in events}
    state = {k: v for k, v in state.items() if k.split('|')[0] in live_ids or k.split('|')[0] in {str(r['event_id']) for r in rows}}
    path = os.path.join(ROOT, 'data', 'prices', f'changes_{season_of(now)}.csv')
    new = not os.path.exists(path)
    with open(path, 'a', newline='') as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        if new:
            w.writeheader()
        w.writerows(changed)
    json.dump(state, open(STATE, 'w'), separators=(',', ':'), sort_keys=True)
    with open(os.path.join(ROOT, 'data', 'prices', 'last_run.json'), 'w') as f:
        json.dump({'run_utc': seen, 'games_listed': len(events), 'games_checked': len(soon),
                   'games_with_bet365_prices': len({r['event_id'] for r in rows}), 'prices_seen': len(rows),
                   'new_or_changed': len(changed)}, f, indent=1)
    print(f'{seen}: {len(soon)} games, {len(rows)} prices, {len(changed)} new or changed')


if __name__ == '__main__':
    main()
