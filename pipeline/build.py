"""Build data/nfl/week.json for the NFL touchdown bookmark.

Downloads nflverse data (play-by-play, snap counts, weekly rosters, injuries,
schedules), fits the anytime-touchdown model on every completed game from the
last three seasons, prices every player for the coming week, finds injury
step-ups, matches players to bet365 names using the price recorder's file, and
writes one compact JSON file the bookmark reads.
"""
import os, sys, json, re, unicodedata, urllib.request
from datetime import datetime, timezone, timedelta
import numpy as np, pandas as pd
from scipy.optimize import minimize

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.environ.get('NFL_DATA_DIR', '/tmp/nflverse')
REL = 'https://github.com/nflverse/nflverse-data/releases/download/'
GAMES_URL = 'https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv'
POS = ['RB', 'WR', 'TE', 'QB']
STATS = ['rec', 'recyd', 'lrec', 'rushyd', 'lrush', 'pyd', 'cmp', 'att', 'ptd', 'pint', 'lpass']
# bet365 market name -> how to get the player's number for a game
MARKETS = {'Receptions': ['rec'], 'Receiving Yards': ['recyd'], 'Rushing Yards': ['rushyd'], 'Rush Attempts': ['car'],
           'Rushing + Receiving Yards': ['rushyd', 'recyd'], 'Passing Yards': ['pyd'], 'Completions': ['cmp'],
           'Passing Attempts': ['att'], 'TD Passes': ['ptd'], 'Interceptions': ['pint'], 'Longest Reception': ['lrec'],
           'Longest Rush': ['lrush'], 'Passing + Rushing Yards': ['pyd', 'rushyd'], 'Longest Pass Completion': ['lpass']}
POISSON = {'TD Passes', 'Interceptions'}
SH = ['s_car', 's_rzcar', 's_glcar', 's_tgt', 's_rztgt', 's_i10tgt']
# recent touchdowns are left out on purpose: tested, they add nothing once chances are in, and they
# made the model chase players whose chances had already gone
FEAT = ['p_s_glcar', 'p_s_rzcar', 'p_s_car', 'p_s_rztgt', 'p_s_i10tgt', 'p_s_tgt', 'l_s_rzcar', 'l_s_tgt', 'l_snp']
TEAMS = {'ARI': 'Arizona Cardinals', 'ATL': 'Atlanta Falcons', 'BAL': 'Baltimore Ravens', 'BUF': 'Buffalo Bills',
         'CAR': 'Carolina Panthers', 'CHI': 'Chicago Bears', 'CIN': 'Cincinnati Bengals', 'CLE': 'Cleveland Browns',
         'DAL': 'Dallas Cowboys', 'DEN': 'Denver Broncos', 'DET': 'Detroit Lions', 'GB': 'Green Bay Packers',
         'HOU': 'Houston Texans', 'IND': 'Indianapolis Colts', 'JAX': 'Jacksonville Jaguars', 'KC': 'Kansas City Chiefs',
         'LA': 'Los Angeles Rams', 'LAC': 'Los Angeles Chargers', 'LV': 'Las Vegas Raiders', 'MIA': 'Miami Dolphins',
         'MIN': 'Minnesota Vikings', 'NE': 'New England Patriots', 'NO': 'New Orleans Saints', 'NYG': 'New York Giants',
         'NYJ': 'New York Jets', 'PHI': 'Philadelphia Eagles', 'PIT': 'Pittsburgh Steelers', 'SEA': 'Seattle Seahawks',
         'SF': 'San Francisco 49ers', 'TB': 'Tampa Bay Buccaneers', 'TEN': 'Tennessee Titans', 'WAS': 'Washington Commanders'}


# ---------------------------------------------------------------- downloads
def fetch(url, name, fresh=True):
    """Download a file, retrying temporary GitHub errors. If it still fails, use the last good copy."""
    import time
    os.makedirs(DATA, exist_ok=True)
    p = os.path.join(DATA, name)
    if (fresh or not os.path.exists(p)) and not os.environ.get('NFL_OFFLINE'):
        err = None
        for attempt in range(5):
            try:
                req = urllib.request.Request(url, headers={'User-Agent': 'nfl-td-tools'})
                with urllib.request.urlopen(req, timeout=300) as r, open(p + '.part', 'wb') as f:
                    f.write(r.read())
                os.replace(p + '.part', p)
                err = None
                break
            except Exception as e:
                err = e; time.sleep(10 * (attempt + 1))
        if err is not None:
            if os.path.exists(p):
                print(f'could not refresh {name} ({err}), using the last good copy')
            else:
                raise err
    return p


def files(season):
    out = {'games': fetch(GAMES_URL, 'games.csv')}
    for y in (season - 2, season - 1, season):
        cur = y == season  # past seasons don't change, so only refresh the current one
        out[('pbp', y)] = fetch(f'{REL}pbp/play_by_play_{y}.csv.gz', f'play_by_play_{y}.csv.gz', cur)
        out[('snaps', y)] = fetch(f'{REL}snap_counts/snap_counts_{y}.csv', f'snap_counts_{y}.csv', cur)
        out[('roster', y)] = fetch(f'{REL}weekly_rosters/roster_weekly_{y}.csv', f'roster_weekly_{y}.csv', cur)
    try:
        out['pstats'] = fetch(f'{REL}stats_player/stats_player_week_{season}.csv', f'stats_player_week_{season}.csv')
    except Exception as e:
        print('no player stats:', e); out['pstats'] = None
    out['injuries'] = fetch(f'{REL}injuries/injuries_{season}.csv', f'injuries_{season}.csv')
    try:
        out['depth'] = fetch(f'{REL}depth_charts/depth_charts_{season}.csv', f'depth_charts_{season}.csv')
    except Exception as e:
        print('no depth chart:', e); out['depth'] = None
    return out


# ---------------------------------------------------------------- per-game tables
def season_table(y, F):
    cols = ['game_id', 'season_type', 'week', 'home_team', 'away_team', 'posteam', 'yardline_100', 'play_type',
            'rush_attempt', 'pass_attempt', 'two_point_attempt', 'touchdown', 'pass_touchdown', 'rush_touchdown',
            'td_team', 'td_player_id', 'rusher_player_id', 'receiver_player_id', 'spread_line', 'total_line',
            'passer_player_id', 'passing_yards', 'receiving_yards', 'rushing_yards', 'complete_pass', 'interception', 'sack']
    p = pd.read_csv(F[('pbp', y)], usecols=cols, low_memory=False)
    p = p[p.season_type.isin(['REG', 'POST'])]
    games = p.groupby('game_id').agg(week=('week', 'first'), home=('home_team', 'first'), away=('away_team', 'first'),
                                     spread=('spread_line', 'first'), total=('total_line', 'first')).reset_index()
    pl = p[(p.two_point_attempt != 1) & p.play_type.isin(['run', 'pass'])].copy()
    pl['rz'] = pl.yardline_100 <= 20; pl['gl'] = pl.yardline_100 <= 5; pl['i10'] = pl.yardline_100 <= 10
    ru = pl[pl.rush_attempt == 1]; pa = pl[(pl.pass_attempt == 1) & pl.receiver_player_id.notna()]
    k = ['game_id', 'posteam']
    tg = pd.DataFrame({'car': ru.groupby(k).size(), 'rzcar': ru[ru.rz].groupby(k).size(), 'glcar': ru[ru.gl].groupby(k).size(),
                       'tgt': pa.groupby(k).size(), 'rztgt': pa[pa.rz].groupby(k).size(), 'i10tgt': pa[pa.i10].groupby(k).size()}).fillna(0)
    tg = tg.reset_index().rename(columns={'posteam': 'team'})

    def cnt(df, key, name):
        return df.groupby(['game_id', 'posteam', key]).size().rename(name).rename_axis(['game_id', 'team', 'pid'])
    pg = pd.concat([cnt(ru, 'rusher_player_id', 'car'), cnt(ru[ru.rz], 'rusher_player_id', 'rzcar'),
                    cnt(ru[ru.gl], 'rusher_player_id', 'glcar'), cnt(pa, 'receiver_player_id', 'tgt'),
                    cnt(pa[pa.rz], 'receiver_player_id', 'rztgt'), cnt(pa[pa.i10], 'receiver_player_id', 'i10tgt')], axis=1).fillna(0).reset_index()
    cp = pa[pa.complete_pass == 1]
    pas = pl[(pl.pass_attempt == 1) & (pl.sack != 1) & pl.passer_player_id.notna()]
    def agg(df, key, col, fn, name):
        return df.groupby(['game_id', 'posteam', key])[col].agg(fn).rename(name).rename_axis(['game_id', 'team', 'pid'])
    extra = pd.concat([
        cp.groupby(['game_id', 'posteam', 'receiver_player_id']).size().rename('rec').rename_axis(['game_id', 'team', 'pid']),
        agg(cp, 'receiver_player_id', 'receiving_yards', 'sum', 'recyd'), agg(cp, 'receiver_player_id', 'receiving_yards', 'max', 'lrec'),
        agg(ru, 'rusher_player_id', 'rushing_yards', 'sum', 'rushyd'), agg(ru, 'rusher_player_id', 'rushing_yards', 'max', 'lrush'),
        agg(pas, 'passer_player_id', 'passing_yards', 'sum', 'pyd'), agg(pas, 'passer_player_id', 'complete_pass', 'sum', 'cmp'),
        pas.groupby(['game_id', 'posteam', 'passer_player_id']).size().rename('att').rename_axis(['game_id', 'team', 'pid']),
        agg(pas, 'passer_player_id', 'pass_touchdown', 'sum', 'ptd'), agg(pas, 'passer_player_id', 'interception', 'sum', 'pint'),
        agg(pas[pas.complete_pass == 1], 'passer_player_id', 'passing_yards', 'max', 'lpass')], axis=1).reset_index()
    tds = p[(p.touchdown == 1) & p.td_player_id.notna()].groupby(['game_id', 'td_player_id']).size().rename('td').reset_index()
    pg = pg.merge(extra, on=['game_id', 'team', 'pid'], how='outer')
    pg = pg.merge(tds.rename(columns={'td_player_id': 'pid'}), on=['game_id', 'pid'], how='outer')
    for c in ['car', 'rzcar', 'glcar', 'tgt', 'rztgt', 'i10tgt', 'td'] + STATS:
        pg[c] = pg[c].fillna(0)
    pg = pg.merge(games[['game_id', 'week']], on='game_id')
    r = pd.read_csv(F[('roster', y)], low_memory=False, usecols=['team', 'position', 'full_name', 'gsis_id', 'pfr_id', 'week', 'status'])
    rw = r[['gsis_id', 'week', 'team']].drop_duplicates(['gsis_id', 'week'])
    pg = pg.merge(rw.rename(columns={'gsis_id': 'pid', 'team': 'rteam'}), on=['pid', 'week'], how='left')
    pg['team'] = pg.team.fillna(pg.rteam)
    pg = pg.dropna(subset=['team']).groupby(['game_id', 'team', 'pid'], as_index=False)[['car', 'rzcar', 'glcar', 'tgt', 'rztgt', 'i10tgt', 'td'] + STATS].sum()
    s = pd.read_csv(F[('snaps', y)])
    s = s[s.offense_snaps > 0][['game_id', 'pfr_player_id', 'player', 'position', 'team', 'offense_snaps', 'offense_pct']]
    pfr2g = r.dropna(subset=['pfr_id']).drop_duplicates('pfr_id').set_index('pfr_id').gsis_id
    s['pid'] = s.pfr_player_id.map(pfr2g)
    s = s.dropna(subset=['pid'])
    t = s[['game_id', 'team', 'pid', 'offense_snaps', 'offense_pct', 'player', 'position']].merge(pg, on=['game_id', 'team', 'pid'], how='outer')
    for c in ['car', 'rzcar', 'glcar', 'tgt', 'rztgt', 'i10tgt', 'td', 'offense_snaps', 'offense_pct'] + STATS:
        t[c] = t[c].fillna(0)
    t = t.merge(games, on='game_id', how='left')
    t['opp'] = np.where(t.team == t.home, t.away, t.home)
    t['is_home'] = (t.team == t.home).astype(int)
    last = r.drop_duplicates('gsis_id', keep='last').set_index('gsis_id')
    t['pos'] = t.pid.map(last.position).fillna(t.position)
    t['name'] = t.pid.map(last.full_name).fillna(t.player)
    t = t.merge(tg.add_prefix('T_').rename(columns={'T_game_id': 'game_id', 'T_team': 'team'}), on=['game_id', 'team'], how='left')
    t['season'] = y
    return t.drop(columns=['player', 'position'])


def prepare(t):
    t = t[t.pos.isin(POS + ['FB'])].copy()
    t.loc[t.pos == 'FB', 'pos'] = 'RB'
    for a, b in [('s_car', 'car'), ('s_rzcar', 'rzcar'), ('s_glcar', 'glcar'), ('s_tgt', 'tgt'), ('s_rztgt', 'rztgt'), ('s_i10tgt', 'i10tgt')]:
        den = t['T_' + b]
        t[a] = np.where(den > 0, t[b] / den.replace(0, np.nan), 0)
        t[a] = t[a].fillna(0)
    t['snp'] = t.offense_pct
    t['ipts'] = np.where(t.is_home == 1, t.total / 2 + t.spread / 2, t.total / 2 - t.spread / 2)
    t['played'] = (t.offense_snaps > 0).astype(int)
    t['key'] = t.season * 100 + t.week
    return t.sort_values(['pid', 'key']).reset_index(drop=True)


def rolling(t, hl=3.0, season_pen=0.35, miss_w=0.5):
    """Decayed averages of each player's shares over his PRIOR games.
    Team games he missed count as games with no role (weight miss_w), so a player
    who hasn't played for weeks loses the role he had before."""
    cols = SH + ['snp', 'td'] + ['car'] + STATS
    out = {f'{p}_{c}': np.full(len(t), np.nan) for p in ('p', 'l') for c in cols}
    out['n_prev'] = np.zeros(len(t)); out['missed'] = np.zeros(len(t))
    a = 0.5 ** (1 / hl)
    played = t[(t.played == 1) & (t.get('syn', 0) == 0)] if 'syn' in t else t[t.played == 1]
    sched = played.groupby(['season', 'team']).week.apply(lambda s: np.array(sorted(set(s)))).to_dict()
    for _, g in t.groupby('pid', sort=False):
        idx = g.index.values; X = g[cols].values; pl = g.played.values; se = g.season.values; tm = g.team.values; wk = g.week.values
        acc = np.zeros(len(cols)); w = 0.0; n = 0; last = None; prev = None; lastw = None; lastteam = None; miss_run = 0
        for j, i in enumerate(idx):
            if prev is not None and se[j] != prev:
                acc *= season_pen; w *= season_pen; last = None; n = 0; lastw = None; miss_run = 0
            if lastw is not None and tm[j] == lastteam:
                sw = sched.get((se[j], tm[j]))
                if sw is not None:
                    m = int(((sw > lastw) & (sw < wk[j])).sum())
                    for _ in range(m):
                        acc = acc * a; w = w * a + miss_w
                    if m: last = np.zeros(len(cols)); miss_run += m
            if w > 0:
                for k, c in enumerate(cols): out[f'p_{c}'][i] = acc[k] / w
                out['n_prev'][i] = n
            if last is not None:
                for k, c in enumerate(cols): out[f'l_{c}'][i] = last[k]
            out['missed'][i] = miss_run
            if pl[j]:
                acc = acc * a + X[j]; w = w * a + 1; n += 1; last = X[j]; miss_run = 0
                lastw = wk[j]; lastteam = tm[j]
            prev = se[j]
    for k, v in out.items():
        t[k] = v
    return t


def prop_means(t, n_max=6, hl=3.0):
    """For each row, the player's expected number in every prop market, from his prior played games
    (this season, topped up from last season if he has fewer than 4). Games that were clearly cut
    short are left out (snaps under half his usual, or for quarterbacks pass attempts under half his
    usual), since a bet needs him to play."""
    a = 0.5 ** (1 / hl)
    vals = {mk: sum(t[c] for c in parts).values for mk, parts in MARKETS.items()}
    out = {mk: np.full(len(t), np.nan) for mk in MARKETS}
    pl = t.played.values; se = t.season.values; snp = t.snp.values; att = t.att.values; isqb = (t.pos == 'QB').values
    for _, g in t.groupby('pid', sort=False):
        idx = g.index.values
        hist = []  # (season, row index) of played games so far
        for i in idx:
            cur = [j for (ss, j) in hist if ss == se[i]]
            if len(cur) < 4:
                cur = [j for (ss, j) in hist if ss in (se[i], se[i] - 1)]
            cur = cur[-n_max:]
            if cur:
                cur = np.array(cur)
                vol = att[cur] if isqb[i] else snp[cur]
                full = vol >= 0.5 * np.median(vol) if len(cur) >= 3 else np.ones(len(cur), bool)
                cur = cur[full]
                w = a ** np.arange(len(cur))[::-1]
                for mk in MARKETS:
                    v = vals[mk][cur]
                    out[mk][i] = (v * w).sum() / w.sum() if len(v) else np.nan
            if pl[i]:
                hist.append((se[i], i))
    for mk in MARKETS:
        t['pm_' + mk] = out[mk]
    return t


def design(t):
    X = t[FEAT].fillna(0).values
    P = np.stack([(t.pos == p).values.astype(float) for p in POS], 1)
    return X, P


def lam(th, X, P, ipts):
    nf = X.shape[1]
    return np.exp(th[nf + 4]) * ipts * (X @ np.exp(th[:nf]) + P @ np.exp(th[nf:nf + 4]))


def fit(d):
    X, P = design(d); y = (d.td.values > 0).astype(float); ip = d.ipts.values
    def nll(th):
        p = 1 - np.exp(-np.clip(lam(th, X, P, ip), 1e-6, None))
        return -(y * np.log(p) + (1 - y) * np.log(1 - p + 1e-12)).sum()
    th0 = np.concatenate([np.full(X.shape[1], -2.0), np.full(4, -4.0), [np.log(0.12)]])
    return minimize(nll, th0, method='L-BFGS-B', options={'maxiter': 3000}).x


# ---------------------------------------------------------------- names
def nn(s):
    s = unicodedata.normalize('NFD', str(s)).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r"[.'\-]", ' ', s); s = re.sub(r'\b(jr|sr|ii|iii|iv|v)\b', '', s)
    return re.sub(r'\s+', '', s)


def loose(s):
    s = unicodedata.normalize('NFD', str(s)).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r"[.'\-]", ' ', s); s = re.sub(r'\b(jr|sr|ii|iii|iv|v)\b', '', s)
    w = s.split()
    return (w[0][:1] + w[-1]) if len(w) >= 2 else s.replace(' ', '')


def r1(x, n=3):
    return None if x is None or (isinstance(x, float) and np.isnan(x)) else round(float(x), n)


# ---------------------------------------------------------------- main build
def main():
    now = datetime.now(timezone.utc)
    S = int(os.environ.get('NFL_SEASON') or (now.year if now.month >= 3 else now.year - 1))
    F = files(S)
    games = pd.read_csv(F['games'])
    gs = games[(games.season == S)]
    from zoneinfo import ZoneInfo
    ET = ZoneInfo('America/New_York')
    gs = gs.copy()
    gs['ko_utc'] = [datetime.strptime(f'{d} {t}', '%Y-%m-%d %H:%M').replace(tzinfo=ET).astimezone(timezone.utc) for d, t in zip(gs.gameday, gs.gametime.fillna('13:00'))]
    # every game not yet finished that kicks off between 4 hours ago and 8 days ahead
    todo = gs[gs.home_score.isna() & (gs.ko_utc > now - timedelta(hours=4)) & (gs.ko_utc < now + timedelta(days=8))]
    if todo.empty:
        todo = gs[gs.home_score.isna()]
        if todo.empty:
            print('No games left this season'); return
        todo = gs[gs.week == todo.week.min()]
    weeks = sorted(int(w) for w in todo.week.unique())
    wk = weeks[-1]
    # keep games of those weeks that have already been played too, so results show
    week_games = todo.copy()

    tables = [season_table(y, F) for y in (S - 2, S - 1, S)]
    t = prepare(pd.concat(tables, ignore_index=True))

    # who is on each team now: latest weekly roster, active players
    r = pd.read_csv(F[('roster', S)], low_memory=False)
    lw = r.week.max()
    rnow = r[(r.week == lw)].drop_duplicates('gsis_id')
    status = rnow.set_index('gsis_id').status.to_dict()
    teamnow = rnow.set_index('gsis_id').team.to_dict()
    inj = pd.read_csv(F['injuries'])
    inj = inj[inj.season_type.isin(['REG', 'POST'])] if 'season_type' in inj else inj
    INJ = {(r.gsis_id, int(r.week)): (r.report_status if isinstance(r.report_status, str) else None,
                                      r.report_primary_injury if isinstance(r.report_primary_injury, str) else
                                      (r.practice_primary_injury if isinstance(getattr(r, 'practice_primary_injury', None), str) else None),
                                      {'Did Not Participate In Practice': 'Not practising', 'Limited Participation in Practice': 'Limited practice',
                                       'Full Participation in Practice': 'Full practice'}.get(getattr(r, 'practice_status', None)))
           for r in inj.itertuples()}
    game_week = dict(zip(week_games.game_id, week_games.week.astype(int)))
    for pid_, st_r in status.items():  # injured reserve on the latest roster counts as ruled out
        if st_r == 'RES':
            for w_ in weeks:
                cur_ = INJ.get((pid_, w_), (None, None, None))
                INJ[(pid_, w_)] = ('Out', cur_[1] or 'Injured reserve', cur_[2])
    for nm in filter(None, os.environ.get('NFL_FAKE_Q', '').split(',')):  # testing only
        for r in rnow[rnow.full_name == nm].itertuples():
            for w_ in weeks: INJ[(r.gsis_id, w_)] = ('Questionable', 'Test', 'Limited practice')
    for nm in filter(None, os.environ.get('NFL_FAKE_OUT', '').split(',')):  # testing only
        for r in rnow[rnow.full_name == nm].itertuples():
            for w_ in weeks: INJ[(r.gsis_id, w_)] = ('Out', 'Test', 'Not practising')

    # synthetic rows for this week's games
    cur = t[(t.season == S) & (t.played == 1)]
    gp = cur.groupby('pid').agg(n=('played', 'size'), pos=('pos', 'last'), name=('name', 'last'), lteam=('team', 'last')).reset_index()
    gp['team'] = gp.pid.map(teamnow).fillna(gp.lteam)
    syn = []
    team_last_week = cur.groupby('team').week.max().to_dict()
    for g in week_games.itertuples():
        for side, team, opp in (('home', g.home_team, g.away_team), ('away', g.away_team, g.home_team)):
            ip = g.total_line / 2 + (g.spread_line / 2 if side == 'home' else -g.spread_line / 2)
            if ip != ip: ip = 22.0
            for p in gp[gp.team == team].itertuples():
                stt = status.get(p.pid, 'ACT')
                if stt not in ('ACT', 'INA', 'RES'):
                    continue
                if stt == 'RES':
                    # only players put on injured reserve since their team's last game (newly ruled out)
                    lastw = cur[(cur.pid == p.pid)].week.max()
                    if lastw != team_last_week.get(team):
                        continue
                syn.append({'pid': p.pid, 'season': S, 'week': int(g.week), 'game_id': g.game_id, 'team': team, 'opp': opp,
                            'is_home': int(side == 'home'), 'pos': p.pos, 'name': p.name, 'ipts': ip, 'played': 0, 'td': 0,
                            'key': S * 100 + int(g.week), 'syn': 1, **{c: 0 for c in SH + ['snp', 'car'] + STATS}})
    t['syn'] = 0
    t = pd.concat([t, pd.DataFrame(syn)], ignore_index=True).sort_values(['pid', 'key', 'syn']).reset_index(drop=True)
    t = rolling(t)
    t = prop_means(t)
    hist = t[(t.syn == 0) & (t.played == 1) & (t.n_prev >= 2) & t.ipts.notna()]
    th = fit(hist)
    up = t[(t.syn == 1) & (t.n_prev >= 1)].copy()
    X, P = design(up)
    up['ipts'] = up.ipts.fillna(22.0)  # game lines not out yet: use an average game
    up['lam'] = lam(th, X, P, up.ipts.values)
    up['p'] = 1 - np.exp(-up.lam)
    nf = len(FEAT)
    up['lin'] = np.exp(th[nf + 4]) * up.ipts.values * (X @ np.exp(th[:nf]))  # the part that comes from his own chances

    # quick self-check on this season (in-sample, just to log)
    Xh, Ph = design(hist[hist.season == S]); ph = 1 - np.exp(-lam(th, Xh, Ph, hist[hist.season == S].ipts.values))
    print(f'season {S} week {wk}: fit on {len(hist)} player-games; this season predicted {ph.mean():.3f} vs actual {(hist[hist.season == S].td > 0).mean():.3f}')

    # ---------------- game logs (this season) for display and step-ups
    cs = t[(t.season == S) & (t.syn == 0)]
    team_games = cs.groupby('team').week.apply(lambda s: sorted(set(s))).to_dict()
    logs = {}
    for pid, g in cs[cs.played == 1].groupby('pid'):
        logs[pid] = [[int(r.week), r.opp, int(round(r.snp * 100)), int(r.car), int(r.tgt), int(r.rzcar + r.rztgt), int(r.glcar + r.i10tgt), int(r.td),
                      int(round(r.s_car * 100)), int(round(r.s_tgt * 100)),
                      int(round(100 * (r.car + r.tgt) / max(1, (r.T_car or 0) + (r.T_tgt or 0)))),
                      int(r.rec), int(r.recyd), int(r.rushyd), int(r.pyd), int(r.cmp), int(r.att), int(r.ptd), int(r.pint), int(r.lrec), int(r.lrush),
                      int(round(100 * (r.rzcar + r.rztgt) / max(1, (r.T_rzcar or 0) + (r.T_rztgt or 0)))),
                      int(round(100 * (r.glcar + r.i10tgt) / max(1, (r.T_glcar or 0) + (r.T_i10tgt or 0)))), int(r.lpass)] for r in g.sort_values('week').itertuples()]

    # ---------------- injury step-ups
    def per_game(rows):
        if not rows: return None
        a = np.array([[x[2], x[3], x[4], x[5]] for x in rows], float)
        return [round(v, 1) for v in a.mean(0)]
    starters = {}
    for pid, g in cs[cs.played == 1].groupby('pid'):
        starters[pid] = g
    steps = {}
    for p in up.itertuples():
        L = logs.get(p.pid, [])
        if len(L) < 3:
            continue
        last = L[-1]; before = L[:-1]
        tg_weeks = team_games.get(p.team, [])
        last_team_week = max(tg_weeks) if tg_weeks else None
        if last[0] != last_team_week:
            continue  # he didn't play his team's last game
        b = per_game(before); a = per_game([last])
        jump_snaps = a[0] - b[0] >= 20
        opp_b = np.mean([x[10] for x in before]); opp_a = last[10]
        jump_opp = opp_a - opp_b >= 6
        if not ((jump_snaps or jump_opp) and a[0] >= 40):
            continue
        # teammates at the same position who were starters and missed the last game or are out this week
        mates = []; seen_mates = set(); mate_ids = []
        for q in up[(up.team == p.team) & (up.pos == p.pos) & (up.pid != p.pid)].pid.tolist() + \
                 [x for x in cs[(cs.team == p.team) & (cs.pos == p.pos) & (cs.pid != p.pid)].pid.unique() if x not in set(up.pid)]:
            QL = logs.get(q, [])
            prior = [x for x in QL if x[0] < last[0]]
            if len(prior) < 2 or np.mean([x[2] for x in prior]) < 50:
                continue
            missed = not any(x[0] == last[0] for x in QL)
            st = INJ.get((q, game_week[p.game_id]), (None, None, None))[0]
            rst = status.get(q)
            if (missed or st in ('Out', 'Doubtful') or rst in ('RES', 'INA')) and q not in seen_mates:
                seen_mates.add(q); mate_ids.append(q)
                nm = cs[cs.pid == q].name.iloc[-1]
                mates.append({'name': nm, 'missed_last': bool(missed), 'this_week': st or {'RES': 'Injured reserve', 'INA': 'Inactive last game'}.get(rst) or ('No report yet' if missed else 'Playing')})
        kind = 'injury' if mates else 'role'
        start = last[0]
        if mates:
            # first week of the current absence streak of the first missing starter
            tw = [w for w in team_games.get(p.team, []) if w <= last[0]]
            for q in mate_ids:
                QW = {x[0] for x in logs.get(q, [])}
                k = len(tw) - 1
                while k >= 0 and tw[k] not in QW: k -= 1
                if k + 1 < len(tw): start = min(start, tw[k + 1]) if start != last[0] else tw[k + 1]
            pre = [x for x in L if x[0] < start]; post = [x for x in L if x[0] >= start]
            if len(pre) >= 2 and post:
                before, b, a = pre, per_game(pre), per_game(post)
                opp_b = np.mean([x[10] for x in pre]); opp_a = np.mean([x[10] for x in post])
        steps[p.pid] = {'kind': kind, 'last_week': int(last[0]), 'since': int(start), 'games_after': int(sum(1 for x in L if x[0] >= start)), 'before': b, 'after': a, 'games_before': len(before), 'mates': mates,
                        'opp_before': round(float(opp_b)), 'opp_after': round(float(opp_a))}

    # ---------------- bet365 names, event ids and opening prices from the recorder
    ev_by_game = {}; opening = {}; ch = None
    cpath = os.path.join(ROOT, 'data', 'prices', f'changes_{S}.csv')
    if os.path.exists(cpath):
        ch = pd.read_csv(cpath, dtype=str)
        ch['ko'] = pd.to_datetime(ch.kickoff_utc, utc=True)
        for g in week_games.itertuples():
            h, a = TEAMS.get(g.home_team), TEAMS.get(g.away_team)
            m = ch[(ch.home == h) & (ch.away == a)]
            if m.empty: continue
            gday = pd.Timestamp(g.gameday, tz='UTC')
            m = m[(m.ko - gday).abs() < pd.Timedelta(days=3)]
            if m.empty: continue
            ev_by_game[g.game_id] = int(m.event_id.iloc[-1])
            pp = m[m.market == 'Player Props']
            for lab, grp in pp.groupby('label'):
                mm = re.match(r'^(.*) \((Anytime TD|First TD Scorer)\)$', lab)
                if not mm: continue
                first = grp.sort_values('seen_utc').iloc[0]
                opening.setdefault((g.game_id, mm.group(1)), {})[mm.group(2)] = [float(first.price), first.seen_utc]

    # ---------------- player props: expected number per game and how spread out results are
    hp = t[(t.syn == 0) & (t.played == 1) & (t.n_prev >= 3) & (t.season >= S - 1)]
    # leave out games that were cut short, as the prices assume a full game
    hp = hp[hp.snp >= 0.3]
    PQ = {}
    for mk, parts in MARKETS.items():
        m = hp['pm_' + mk].fillna(0); y = sum(hp[c] for c in parts)
        ok = m > (0.4 if mk in ('Receptions', 'Rush Attempts', 'Completions', 'Passing Attempts', 'TD Passes', 'Interceptions') else 4)
        if mk in ('Completions', 'Passing Attempts', 'Passing Yards', 'TD Passes', 'Interceptions', 'Passing + Rushing Yards'):
            ok &= hp.pos == 'QB'
        m, y = m[ok], y[ok]
        if mk in POISSON:
            PQ[mk] = {'type': 'pois', 'scale': r1(y.sum() / m.sum(), 3)}
            continue
        edges = list(np.quantile(m, [.2, .4, .6, .8]))
        bins = np.digitize(m, edges)
        PQ[mk] = {'type': 'ratio', 'edges': [r1(e, 2) for e in edges],
                  'q': [[r1(v, 3) for v in np.percentile((y / m)[bins == b], np.arange(1, 100))] for b in range(len(edges) + 1)]}
    if os.environ.get('NFL_BACKTEST'):
        hq = hp[hp.season == S - 1]; BQ = {}
        for mk, parts in MARKETS.items():
            if mk in POISSON:
                m = hq['pm_' + mk].fillna(0); y = sum(hq[c] for c in parts); ok = (m > .4) & (hq.pos == 'QB')
                BQ[mk] = {'type': 'pois', 'scale': r1(y[ok].sum() / m[ok].sum(), 3)}; continue
            m = hq['pm_' + mk].fillna(0); y = sum(hq[c] for c in parts)
            ok = m > (0.4 if mk in ('Receptions', 'Rush Attempts', 'Completions', 'Passing Attempts') else 4)
            if mk in ('Completions', 'Passing Attempts', 'Passing Yards', 'Passing + Rushing Yards'): ok &= hq.pos == 'QB'
            m, y = m[ok], y[ok]; edges = list(np.quantile(m, [.2, .4, .6, .8])); bins = np.digitize(m, edges)
            BQ[mk] = {'type': 'ratio', 'edges': [r1(e, 2) for e in edges], 'q': [[r1(v, 3) for v in np.percentile((y / m)[bins == b], np.arange(1, 100))] for b in range(5)]}
        rows = {}
        for r in t[(t.syn == 0) & (t.played == 1) & (t.season == S)].itertuples():
            ms = {mk: r1(getattr(r, 'pm_' + mk.replace(' ', '_').replace('+', '_')), 2) for mk in []}
            rows.setdefault(nn(r.name), {})[int(r.week)] = [[r1(t.at[r.Index, 'pm_' + mk], 2) for mk in MARKETS], [float(sum(getattr(r, c) for c in parts)) for parts in MARKETS.values()]]
        os.makedirs(os.path.join(ROOT, 'backtest'), exist_ok=True)
        json.dump({'markets': list(MARKETS), 'pq': BQ, 'rows': rows}, open(os.path.join(ROOT, 'backtest', 'props2026.json'), 'w'), separators=(',', ':'))
        print('wrote props backtest file')

    def prop_out(i):
        out = {}
        for mk in MARKETS:
            v = up.at[i, 'pm_' + mk]
            if v == v and v > 0.05: out[mk] = r1(v, 2)
        return out

    # opening bet365 prices for every player market, from the recorder
    opening_props = {}
    if os.path.exists(cpath):
        for g in week_games.itertuples():
            h, a = TEAMS.get(g.home_team), TEAMS.get(g.away_team)
            m = ch[(ch.home == h) & (ch.away == a) & (ch.market == 'Player Props')]
            if m.empty: continue
            m = m[(m.ko - pd.Timestamp(g.gameday, tz='UTC')).abs() < pd.Timedelta(days=3)].sort_values('seen_utc')
            for lab, grp in m.groupby('label'):
                mm = re.match(r'^(.*) \(([^()]*)\)$', lab)
                if not mm or mm.group(2) not in MARKETS: continue
                f = grp.iloc[0]
                opening_props.setdefault((g.game_id, mm.group(1)), {})[mm.group(2)] = [float(f.line), float(f.price) if f.price == f.price else None, float(f.under) if isinstance(f.under, str) else None, f.seen_utc]

    # ---------------- projected step-ups: a starter who played last week is ruled out this week.
    # Half his chances go to teammates at his position, shared by their snaps (tested on this
    # season's absences: clearly better than ignoring the absence, and well calibrated).
    boost, watch, news = {}, {}, []
    for (gid, team, pos), grp in up.groupby(['game_id', 'team', 'pos']):
        wk_ = game_week[gid]
        if not grp.lin.notna().any(): continue
        top = grp.lin.idxmax()
        firm, maybe = [], []
        for r in grp.itertuples():
            st_, injw_, prac_ = INJ.get((r.pid, wk_), (None, None, None))
            L = logs.get(r.pid, [])
            tw = team_games.get(team, [])
            played_last = bool(L) and bool(tw) and L[-1][0] == max(tw)
            starter = bool(L) and (np.mean([x[2] for x in L[-4:]]) >= 40 or r.Index == top)
            if not (starter and played_last): continue
            if st_ in ('Out', 'Doubtful'):
                firm.append(r)
            elif st_ == 'Questionable' or (st_ is None and prac_ == 'Not practising'):
                maybe.append(r)
            if st_ or prac_ == 'Not practising':
                news.append({'g': gid, 't': team, 'pos': pos, 'id': r.pid, 'n': r.name, 'st': st_, 'prac': prac_, 'injw': injw_,
                             'kind': 'firm' if st_ in ('Out', 'Doubtful') else 'maybe'})
        def share(outs, store, tag):
            mates = grp[~grp.pid.isin([o.pid for o in outs])]
            mates = mates[[INJ.get((q, wk_), (None, None, None))[0] not in ('Out', 'Doubtful') for q in mates.pid]]
            if mates.empty: return
            wts = mates.p_snp.fillna(0).clip(lower=0.05); wts = wts / wts.sum()
            extra = 0.5 * sum(o.lin for o in outs)
            for (i, r), wt in zip(mates.iterrows(), wts):
                base_l = r.lam + (wt * 0.5 * sum(o.lin for o in firm) if tag == 'watch' and firm else 0)
                store[i] = {'p': r1(1 - np.exp(-(base_l + wt * extra)), 4), 'out': [o.name for o in outs]}
        if firm: share(firm, boost, 'firm')
        if maybe: share(firm + maybe if firm else maybe, watch, 'watch')
    # ---------------- role going down, and players who changed team this season
    team_hist = cs[cs.played == 1].sort_values('week').groupby('pid').team.apply(list).to_dict()
    def role_down(L):
        if len(L) < 5: return None
        last2, prev = L[-2:], L[-6:-2]
        sb, sa = np.mean([x[2] for x in prev]), np.mean([x[2] for x in last2])
        cb, ca = np.mean([x[3] + x[4] for x in prev]), np.mean([x[3] + x[4] for x in last2])
        zb, za = np.mean([x[5] for x in prev]), np.mean([x[5] for x in last2])
        if (sb - sa >= 15 or (cb >= 4 and ca <= 0.6 * cb)) and za <= zb:
            return {'snp': [round(sb), round(sa)], 'touch': [round(cb, 1), round(ca, 1)], 'rz': [round(zb, 1), round(za, 1)]}
        return None

    # ---------------- first touchdown: his share of every touchdown expected in the game
    # P(first) = his expected TDs / all expected TDs in the game (plus 0.15 for defence, kick
    # returns and players not priced) x P(the game has a touchdown). Tested on 2026: expected
    # 156.8 first scorers among priced players against 157 actual.
    lam_eff = {}
    for i, r in up.iterrows():
        st_ = INJ.get((r.pid, game_week[r.game_id]), (None, None, None))[0]
        if st_ in ('Out',): continue
        pe = boost[i]['p'] if i in boost else r.p
        lam_eff[i] = -np.log(max(1e-6, 1 - pe))
    game_lam = {}
    for i, l in lam_eff.items():
        game_lam[up.at[i, 'game_id']] = game_lam.get(up.at[i, 'game_id'], 0) + l
    def p_first(i):
        if i not in lam_eff: return None
        G = game_lam[up.at[i, 'game_id']] + 0.15
        return r1(lam_eff[i] / G * (1 - np.exp(-G)), 4)

    # ---------------- depth chart (ESPN via nflverse): position and rank now, and a week ago
    DC = {}
    if F.get('depth') and os.path.exists(F['depth']):
        dc = pd.read_csv(F['depth'], usecols=['dt', 'team', 'gsis_id', 'pos_abb', 'pos_rank', 'pos_grp'], low_memory=False)
        dc = dc[dc.pos_abb.isin(['QB', 'RB', 'WR', 'TE']) & (dc.pos_grp != 'Special Teams') & dc.gsis_id.notna()]
        dc['ts'] = pd.to_datetime(dc.dt, utc=True)
        for team, g in dc.groupby('team'):
            latest = g.ts.max()
            prev_ts = g.ts[g.ts <= latest - pd.Timedelta(days=6)]
            now_ = g[g.ts == latest].groupby('gsis_id').agg(pos=('pos_abb', 'first'), rank=('pos_rank', 'min'))
            prev = g[g.ts == prev_ts.max()].groupby('gsis_id').agg(pos=('pos_abb', 'first'), rank=('pos_rank', 'min')) if len(prev_ts) else None
            for pid_, r in now_.iterrows():
                pr = int(prev.at[pid_, 'rank']) if prev is not None and pid_ in prev.index and prev.at[pid_, 'pos'] == r.pos else None
                DC[pid_] = [r.pos, int(r['rank']), pr, latest.strftime('%Y-%m-%d')]

    # ---------------- context only: touchdowns each defence allowed to each position, last 5 games
    # (tested: once the game total is in the price, this adds nothing, so it's shown but not used)
    DA = {}
    dg = cs[cs.played == 1].groupby(['opp', 'week', 'pos']).td.sum().unstack('pos').fillna(0)
    for team, g in dg.groupby(level=0):
        g = g.sort_index(level=1).tail(5)
        DA[team] = {pos: int(g[pos].sum()) if pos in g else 0 for pos in POS}
        DA[team]['g'] = int(len(g))
    ng = cs[cs.played == 1].groupby(['opp', 'week']).ngroups
    DL = {pos: r1(cs[(cs.played == 1) & (cs.pos == pos)].td.sum() / max(1, ng) * 5, 1) for pos in POS}

    # ---------------- kickers: kicking points (3 per field goal, 1 per extra point), from nflverse
    kickers, kres = [], {}
    if F.get('pstats') and os.path.exists(F['pstats']):
        ks = pd.read_csv(F['pstats'], low_memory=False, usecols=['player_id', 'player_display_name', 'position', 'season_type', 'team', 'week', 'fg_made', 'pat_made', 'fg_att', 'pat_att'])
        ks = ks[(ks.position == 'K') & ks.season_type.isin(['REG', 'POST'])].copy()
        ks['kp'] = 3 * ks.fg_made.fillna(0) + ks.pat_made.fillna(0)
        recent_k = set(sorted(ks.week.unique())[-3:])
        for pid_, g in ks[ks.week.isin(recent_k)].groupby('player_id'):
            kres[pid_] = {int(r.week): int(r.kp) for r in g.itertuples()}
        for g in week_games.itertuples():
            for team, opp in ((g.home_team, g.away_team), (g.away_team, g.home_team)):
                tk = ks[ks.team == team]
                if tk.empty: continue
                # the kicker who actually took the team's kicks most recently (not a kick-off specialist)
                kicks = tk[(tk.fg_att.fillna(0) + tk.pat_att.fillna(0)) > 0]
                if kicks.empty: continue
                kid = kicks.sort_values('week').player_id.iloc[-1]
                kg = tk[(tk.player_id == kid) & ((tk.fg_att.fillna(0) + tk.pat_att.fillna(0)) > 0)].sort_values('week').tail(6)
                kickers.append({'id': kid, 'n': kg.player_display_name.iloc[-1], 't': team, 'o': opp, 'g': g.game_id, 'pos': 'K',
                                'vals': [[int(r.week), int(r.kp)] for r in kg.itertuples()]})

    players = []
    for p in up.sort_values(['game_id', 'team', 'p'], ascending=[True, True, False]).itertuples():
        names = {k[1] for k in opening if k[0] == p.game_id}
        bk = None
        for cand in names:
            if nn(cand) == nn(p.name): bk = cand; break
        if bk is None:
            lo = [c for c in names if loose(c) == loose(p.name)]
            if len(lo) == 1: bk = lo[0]
        o = opening.get((p.game_id, bk), {}) if bk else {}
        st, injury, prac = INJ.get((p.pid, game_week[p.game_id]), (None, None, None))
        L = logs.get(p.pid, [])
        tw = team_games.get(p.team, [])
        missed_last = bool(tw) and (not L or L[-1][0] != max(tw))
        th_ = team_hist.get(p.pid, [])
        prev_team = next((x for x in reversed(th_) if x != p.team), None) if th_ and th_[-1] != p.team or len(set(th_)) > 1 else None
        players.append({'id': p.pid, 'dc': DC.get(p.pid), 'pf': p_first(p.Index), 'ml': missed_last, 'pb': boost.get(p.Index), 'pw': watch.get(p.Index), 'prac': prac, 'rd': role_down(L), 'tc': prev_team, 'n': p.name, 'bk': bk, 'g': p.game_id, 't': p.team, 'o': p.opp, 'pos': p.pos,
                        'p': r1(p.p, 4), 'inj': st, 'injw': injury,
                        'oa': o.get('Anytime TD'), 'of': o.get('First TD Scorer'), 'm': prop_out(p.Index),
                        'op': opening_props.get((p.game_id, bk)) if bk else None,
                        'log': logs.get(p.pid, [])[-6:], 'step': steps.get(p.pid),
                        'season': {'g': len(logs.get(p.pid, [])), 'td': int(sum(x[7] for x in logs.get(p.pid, [])))}})

    # starter back: a fit starter who missed recent games returns, so the backup who covered for him loses his role
    from collections import defaultdict
    grp = defaultdict(list)
    for x in players: grp[(x['g'], x['t'], x['pos'])].append(x)
    for xs in grp.values():
        for S in xs:
            L = S['log']
            if not S['ml'] or S['inj'] in ('Out', 'Doubtful') or not L: continue
            # only when the depth chart has him back as a starter (rules out benched players)
            if not S['dc'] or S['dc'][1] is None or S['dc'][1] > {'QB': 1, 'RB': 1, 'WR': 3, 'TE': 1}.get(S['pos'], 1): continue
            last_w = L[-1][0]
            pre = [r[2] for r in L if r[0] <= last_w][-4:]
            if not pre or sum(pre) / len(pre) < 50: continue
            away = [w for w in team_games.get(S['t'], []) if w > last_w]
            if not away: continue
            S['rt'] = len(away)
            for X in xs:
                if X is S: continue
                a = [r[2] for r in X['log'] if r[0] in away]
                b = [r[2] for r in X['log'] if r[0] <= last_w][-4:]
                if not a or not b: continue
                ma, mb = sum(a) / len(a), sum(b) / len(b)
                if ma - mb >= 20 and ma >= 1.4 * max(mb, 1):
                    X['sb'] = {'n': S['n'], 'with': round(mb), 'without': round(ma), 'g': len(a)}

    # results for settling bets: every player-week this season (played or not, with TDs)
    res = {}
    recent = set(sorted(cs.week.unique())[-3:])
    for pid, g in cs[cs.week.isin(recent)].groupby('pid'):
        res[pid] = {int(r.week): ([int(r.td), int(r.rec), int(r.recyd), int(r.rushyd), int(r.car), int(r.pyd), int(r.cmp), int(r.att), int(r.ptd), int(r.pint), int(r.lrec), int(r.lrush), int(r.lpass)] if r.played else -1) for r in g.itertuples()}
    done_weeks = sorted(int(w) for w in gs[gs.home_score.notna()].week.unique())

    out = {'built_utc': now.strftime('%Y-%m-%dT%H:%M:%SZ'), 'season': S, 'week': wk, 'weeks': weeks,
           'data_to_week': int(cs.week.max()) if len(cs) else None, 'done_weeks': done_weeks,
           'games': [{'id': g.game_id, 'home': g.home_team, 'away': g.away_team, 'homeName': TEAMS.get(g.home_team), 'awayName': TEAMS.get(g.away_team),
                      'ko': g.ko_utc.strftime('%Y-%m-%dT%H:%M:%SZ'), 'wk': int(g.week), 'hs': r1(g.home_score, 0), 'as': r1(g.away_score, 0), 'spread': r1(g.spread_line, 1), 'total': r1(g.total_line, 1) if g.total_line == g.total_line else None, 'ev': ev_by_game.get(g.game_id)}
                     for g in week_games.sort_values('ko_utc').itertuples()],
           'players': players, 'kickers': kickers, 'kres': kres, 'news': news, 'da': DA, 'dl': DL, 'results': res, 'res_cols': ['td', 'rec', 'recyd', 'rushyd', 'car', 'pyd', 'cmp', 'att', 'ptd', 'pint', 'lrec', 'lrush', 'lpass'],
           'markets': {k: v for k, v in MARKETS.items()}, 'pq': PQ,
           'model': {'fit_rows': int(len(hist)), 'note': 'his share of his team\'s carries, targets, red zone and goal line chances and his snaps over recent games (not his past touchdowns), scaled by how many points his team is expected to score.'}}
    os.makedirs(os.path.join(ROOT, 'data', 'nfl'), exist_ok=True)
    # bet365 kick-off prices for games played in the last 3 weeks (the last price the recorder saw)
    closing = {}
    if ch is not None and len(ch):
        past = ch[(ch.ko < pd.Timestamp(now)) & (ch.ko > pd.Timestamp(now) - pd.Timedelta(days=21)) & (ch.market == 'Player Props')]
        past = past[pd.to_datetime(past.seen_utc, utc=True) <= past.ko]
        for (evid, lab, line), grp in past.groupby(['event_id', 'label', 'line']):
            last = grp.sort_values('seen_utc').iloc[-1]
            closing.setdefault(str(evid), {})[f'{lab}|{float(line):g}'] = [r1(float(last.price), 2) if last.price == last.price else None,
                                                                   r1(float(last.under), 2) if isinstance(last.under, str) else None]
    with open(os.path.join(ROOT, 'data', 'nfl', 'closing.json'), 'w') as f:
        json.dump({'built_utc': now.strftime('%Y-%m-%dT%H:%M:%SZ'), 'ev': closing}, f, separators=(',', ':'))
    with open(os.path.join(ROOT, 'data', 'nfl', 'week.json'), 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print(f'wrote week {wk}: {len(out["games"])} games, {len(players)} players, {sum(1 for x in players if x["step"])} step-ups, '
          f'{sum(1 for x in players if x["bk"])} matched to bet365, {len(ev_by_game)} games matched to events')


if __name__ == '__main__':
    main()
