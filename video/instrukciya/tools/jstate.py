# Локальная тестовая база: сдвинуть план синтетического пользователя, чтобы снять экраны середины пути и итога.
import sqlite3, json, sys, datetime, os
uid, mode = int(sys.argv[1]), sys.argv[2]
db = sqlite3.connect(os.environ.get('DB_PATH', 'data/karta.db'))   # только локальная тестовая база
j = json.loads(db.execute('select journey_json from users where id=?', (uid,)).fetchone()[0])
if 'orig' not in j: j['orig'] = {'start': j['plan']['startDate']}
today = datetime.date(2026, 12, 7)
def d(n): return (today - datetime.timedelta(days=n)).isoformat()
def fill(start_ago, weeks_done, mood_list, week_entries):
    j['plan']['startDate'] = d(start_ago)
    checks = []
    for n in range(1, weeks_done + 1):
        base = start_ago - (n - 1) * 7
        for k in range(4): checks.append({'date': d(base - k), 'id': f'w{n}s'})
        for t in (1, 2):
            if not (n == 4 and t == 2): checks.append({'date': d(base - 4 - t), 'id': f'w{n}t{t}'})
    j['checks'] = checks
    j['weeks'] = [{'week': n, 'mood': mood_list[n - 1], 'load': 'ok', 'date': d(start_ago - n * 7 + 1)} for n in range(1, week_entries + 1)]
if mode == 'checkin': fill(7, 1, [7], 0)          # неделя 1 позади, сверка ещё не пройдена
elif mode == 'mid': fill(15, 2, [7, 7], 2); j['checks'].append({'date': d(1), 'id': 'w3s'})   # середина, отметка вчера
elif mode == 'review': fill(29, 4, [7, 7, 8, 8], 4)
j.pop('orig', None)
db.execute('update users set journey_json=? where id=?', (json.dumps(j, ensure_ascii=False), uid)); db.commit()
print('ok', mode, j['plan']['startDate'], len(j['checks']))
