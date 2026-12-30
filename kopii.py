#!/usr/bin/python3
"""Копии баз всех магазинов этого сервера на Google Диск.

  sudo kopii install           подключить Google Диск и загружать копии каждый день
  sudo kopii now               сделать новые копии и загрузить их сейчас
  sudo kopii status            состояние
  sudo kopii list              копии на Google Диске
  sudo kopii get МАГАЗИН [КОПИЯ]  вернуть копию с Google Диска на этот сервер
  sudo kopii add ПАПКА         добавить приложение из /var/backups
  sudo kopii drop ПАПКА        больше не загружать копии приложения
  sudo kopii remove            выключить загрузку, копии на Диске остаются

Файлы принимает программа Google Apps Script в аккаунте владельца (папка kopii хранилища).
Она видит только свои файлы. Адрес программы и ключ лежат только в /etc/kopii.json этого сервера.
Программы магазинов этот файл не меняет.
"""
import base64, builtins, datetime, fcntl, hashlib, json, os, re, secrets, shutil, signal, subprocess, sys, time, urllib.error, urllib.request

CONF, BIN = '/etc/kopii.json', '/usr/local/bin/kopii'
BACK, STATE, UNITS = '/var/backups', '/var/lib/kopii.json', '/etc/systemd/system'
FROM = '/var/lib/kopii'                  # сюда команда get кладёт копии с Диска
# Папка копий: название папки на Диске, команда магазина, папка фото
SHOPS = {
    'wlc': ('WoodLasercut Qazaqstan', 'wlc', '/var/lib/wlc/photos'),
    'rise': ('Rise', 'rise', '/var/lib/rise/photos'),
    'shop-jasmin': ('Жасмин', 'jasmin', '/var/lib/shop-jasmin/files'),
    'shop-market': ('Свой магазин', 'market', '/var/lib/shop-market/files'),
    'shop-diamond': ('Diamond', 'diamond', '/var/lib/shop-diamond/files'),
}
MORE = {
    'nurgul': ('Нургуль Клининг', 'nurgul', '/var/lib/nurgul/photos'),
    'shop-zharnama': ('ShielyZharnama', 'zharnama', '/var/lib/shop-zharnama/files'),
}
KEEP = 30                               # сколько копий хранить на Диске для каждого магазина
FRESH = 20 * 3600                       # копия моложе этого срока считается новой
DAY = re.compile(r'\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d')
URL = re.compile(r'https://script\.google\.com/macros/s/[\w-]{20,200}/exec')
UPLOAD = 'https://www.googleapis.com/upload/drive/'
ALMATY = datetime.timezone(datetime.timedelta(hours=5))

SERVICE = f"""[Unit]
Description=Copies of shop databases to Google Drive
Wants=network-online.target
After=network-online.target postgresql.service

[Service]
Type=oneshot
ExecStart=/usr/bin/python3 -I {BIN} daily
ProtectHome=yes
Nice=10
TimeoutStartSec=3600
"""
TIMER = """[Unit]
Description=Copies of shop databases to Google Drive

[Timer]
OnCalendar=*-*-* 04:30:00 Asia/Almaty
Persistent=true

[Install]
WantedBy=timers.target
"""


class Bad(Exception):
    pass


def print(*a, **k):
    try:
        builtins.print(*a, **k)
    except OSError:
        pass


def stop(text):
    print('\nСТОП. ' + text)
    sys.exit(1)


def write(path, text, mode=0o600):
    tmp = path + '.new'
    if os.path.exists(tmp):
        os.unlink(tmp)
    with os.fdopen(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, mode), 'w') as f:
        f.write(text)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def load(path):
    try:
        return json.load(open(path))
    except FileNotFoundError:
        return {}


def conf():
    c = load(CONF)
    return c if c.get('url') else stop('Google Диск не подключён. Введите: sudo kopii install')


def shops(c):
    """Магазины этого сервера: те, у которых есть папка копий или команда."""
    known = {**SHOPS, **{x: MORE.get(x) or (x, '', '') for x in c.get('add', [])}}
    return {k: v for k, v in known.items() if k not in c.get('drop', []) and (os.path.isdir(f'{BACK}/{k}') or (v[1] and os.path.exists('/usr/local/bin/' + v[1])))}


# ---------- Google ----------
def ask(c, a, **p):
    """Запрос к программе в Google. При сбое сети программа повторяет запрос."""
    body = json.dumps({'a': a, 'key': c['key'], **p}).encode()
    why = ''
    for n in range(4):
        if n:
            time.sleep(5 * 3 ** (n - 1))
        try:
            q = urllib.request.Request(c['url'], body, {'Content-Type': 'application/json', 'User-Agent': 'home-apps'})
            with urllib.request.urlopen(q, timeout=300) as r:
                text = r.read()
        except urllib.error.HTTPError as e:
            why = f'Google ответил {e.code}'
            if e.code in (401, 403, 404):
                raise Bad(why + '. Проверьте адрес и доступ «Все» в программе Google')
            continue
        except OSError as e:
            why = f'нет связи с Google: {e}'
            continue
        try:
            d = json.loads(text)
        except ValueError:
            raise Bad('Google вернул страницу, а не ответ программы. Проверьте доступ «Все» в программе Google')
        if d.get('ok'):
            return d
        if d.get('error') == 'google':
            why = 'Google: ' + str(d.get('text'))
            continue
        raise Bad({'key': 'программа Google не принимает ключ этого сервера', 'none': 'такой копии на Диске нет', 'md5': 'файл на Диске отличается от копии'}.get(d.get('error'), f'программа Google: {d.get("error")}'))
    raise Bad(why)


def send(url, path):
    """Отправляет файл на адрес, который дал Google."""
    if not url.startswith(UPLOAD):
        raise Bad('Google дал неверный адрес загрузки')
    with open(path, 'rb') as f:
        q = urllib.request.Request(url, f, {'Content-Type': 'application/octet-stream', 'Content-Length': str(os.path.getsize(path)), 'User-Agent': 'home-apps'}, method='PUT')
        with urllib.request.urlopen(q, timeout=1800) as r:
            r.read()


def md5(path):
    h = hashlib.md5()
    with open(path, 'rb') as f:
        while d := f.read(1 << 20):
            h.update(d)
    return h.hexdigest()


# ---------- копии ----------
def newest(k):
    """Готовые копии магазина на этом сервере, новые первыми."""
    d = f'{BACK}/{k}'
    return sorted((x for x in (os.listdir(d) if os.path.isdir(d) else []) if DAY.fullmatch(x) and os.path.isfile(f'{d}/{x}/base.dump')), reverse=True)


def age(name):
    return time.time() - datetime.datetime.strptime(name, '%Y-%m-%d_%H-%M-%S').replace(tzinfo=ALMATY).timestamp()


def when(name):
    return datetime.datetime.strptime(name[:19], '%Y-%m-%d_%H-%M-%S').strftime('%d.%m.%Y %H:%M')


def fresh(k, cmd, force):
    """Новая копия базы. Её делает программа самого магазина. Возвращает имя копии и замечание."""
    have, note = newest(k), ''
    if force or not have or age(have[0]) > FRESH:
        exe = '/usr/local/bin/' + cmd
        if cmd and os.path.exists(exe):
            r = subprocess.run(['/usr/bin/python3', '-I', exe, 'backup'], stdin=subprocess.DEVNULL, capture_output=True, text=True, timeout=1800)
            if r.returncode:
                note = 'новая копия не сделана: ' + (r.stdout + r.stderr).strip()[-200:]
        else:
            note = 'команды магазина нет, новая копия не сделана'
    have = newest(k)
    if not have:
        raise Bad(note or 'копий ещё нет')
    if not note and age(have[0]) > 36 * 3600:
        note = 'последняя копия старая'
    return have[0], note


def upload(c, k, v, force):
    name, note = fresh(k, v[1], force)
    path, file = f'{BACK}/{k}/{name}/base.dump', name + '.dump'
    if subprocess.run(['pg_restore', '-l', path], capture_output=True).returncode:
        raise Bad('копия повреждена: ' + name)
    sum_ = md5(path)
    there = ask(c, 'list', shop=v[0])['files']
    if not any(f['name'] == file and f.get('md5Checksum') == sum_ for f in there):
        for n in range(3):
            try:
                send(ask(c, 'start', shop=v[0], name=file, size=os.path.getsize(path))['url'], path)
                ask(c, 'check', shop=v[0], name=file, md5=sum_)
                break
            except (OSError, Bad) as e:
                if n == 2:
                    raise Bad(f'файл не загружен: {e}')
                time.sleep(10)
    if not note:                         # старые копии убираем только после удачной загрузки новой
        ask(c, 'prune', shop=v[0], keep=KEEP)
    return name, note


def work(force):
    c = conf()
    lock = open('/run/kopii.lock', 'w')
    fcntl.flock(lock, fcntl.LOCK_EX)
    st, bad = load(STATE), 0
    todo = shops(c)
    if not todo:
        stop('Магазинов на этом сервере нет.')
    for k, v in todo.items():
        try:
            name, note = upload(c, k, v, force)
            st[k] = {'ok': name, 'err': note}
        except (Bad, OSError, subprocess.SubprocessError) as e:
            name, note = '', str(e)
            st[k] = {**st.get(k, {}), 'err': note}
        bad += bool(note)
        print(f'    {v[0]}: ' + (f'загружена копия {when(name)}' if name else 'НЕ ЗАГРУЖЕНА') + (f'. Внимание: {note}' if note else ''))
        write(STATE, json.dumps(st, ensure_ascii=False))
    return bad


def now():
    if work(True):
        stop('Есть ошибки. Пришлите снимок этого текста.')
    print('ГОТОВО. Все копии на Google Диске проверены.')


def daily():
    if work(False):
        sys.exit(1)


def status():
    c, st = conf(), load(STATE)
    on = subprocess.run(['systemctl', 'is-active', 'kopii.timer'], capture_output=True, text=True).stdout.strip() == 'active'
    print('Загрузка: ' + ('каждый день в 04:30' if on else 'ВЫКЛЮЧЕНА. Введите: sudo kopii install'))
    for k, v in shops(c).items():
        s = st.get(k, {})
        late = s.get('ok') and age(s['ok']) > 50 * 3600
        print(f'    {v[0]}: ' + ('последняя копия на Диске ' + when(s['ok']) if s.get('ok') else 'на Диске копий нет') + (f'. ОШИБКА: {s["err"]}' if s.get('err') else '. Внимание: копия старая' if late else ''))
    rest = [x for x in sorted(os.listdir(BACK)) if x not in shops(c) and newest(x)] if os.path.isdir(BACK) else []
    if rest:
        print('Без загрузки: ' + ', '.join(rest) + '. Добавить: sudo kopii add ПАПКА')


def listing():
    c = conf()
    for k, v in shops(c).items():
        print(f'{v[0]} ({k})')
        for f in sorted(ask(c, 'list', shop=v[0])['files'], key=lambda f: f['name'], reverse=True):
            print(f'    {f["name"][:19]}  {int(f["size"]) / 1024:.0f} КБ')


def get(k='', name=''):
    """Возвращает копию с Диска на сервер. Базу магазина эта команда не меняет."""
    c = conf()
    known = {**MORE, **SHOPS, **shops(c)}
    k = k if k in known else next((x for x, v in known.items() if k and k in (v[1], v[0])), '') or stop('Назовите магазин: ' + ', '.join(v[1] or x for x, v in shops(c).items()))
    title, cmd, photos = known[k]
    names = sorted(f['name'][:19] for f in ask(c, 'list', shop=title)['files'])
    name = name or (names or [stop('На Диске нет копий этого магазина.')])[-1]
    if name not in names:
        stop('Такой копии на Диске нет. Введите: sudo kopii list')
    # Отдельная папка: команда restore удаляет самые старые копии из папки магазина ещё до чтения копии.
    top, tmp = f'{FROM}/{k}/{name}', f'{FROM}/{k}/.{name}'
    shutil.rmtree(f'{FROM}/{k}', ignore_errors=True)
    os.makedirs(tmp, 0o700)
    with open(tmp + '/base.dump', 'wb') as f:
        while True:
            d = ask(c, 'get', shop=title, name=name + '.dump', **{'from': f.tell()})
            part = base64.b64decode(d['data'])
            f.write(part)
            if f.tell() >= d['size'] or not part:
                break
    if md5(tmp + '/base.dump') != d['md5'] or subprocess.run(['pg_restore', '-l', tmp + '/base.dump'], capture_output=True).returncode:
        shutil.rmtree(tmp)
        stop('Копия с Диска повреждена. Ничего не изменено.')
    # На Диске лежит только база. Команда restore меняет и фото, поэтому кладём рядом нынешние фото.
    if photos and os.path.isdir(photos):
        shutil.copytree(photos, f'{tmp}/{os.path.basename(photos)}', ignore=shutil.ignore_patterns('*.tmp', '*.new'))
    os.rename(tmp, top)
    print('ГОТОВО. Копия на сервере: ' + top)
    print('База магазина ещё не изменена.' + (f' Вернуть данные: sudo {cmd} restore {top}' if cmd else ''))


def change(add, k=''):
    k = k.lower()
    c = conf()
    if k not in SHOPS and k not in MORE and not (re.fullmatch(r'[\w-]+', k) and os.path.isdir(f'{BACK}/{k}')):
        stop(f'Нет такой папки: {BACK}/{k}. Введите: sudo kopii status')
    a, d = set(c.get('add', [])) - {k}, set(c.get('drop', [])) - {k}
    if add and k not in SHOPS:
        a.add(k)
    if not add and k in SHOPS:
        d.add(k)
    write(CONF, json.dumps({**c, 'add': sorted(a), 'drop': sorted(d)}))
    print('ГОТОВО.')
    status()


# ---------- установка ----------
def install():
    if os.path.exists(BIN):
        os.chmod(BIN, 0o755)             # curl создаёт файл без права запуска
    if not shutil.which('pg_restore'):
        stop('PostgreSQL не найден на этом сервере.')
    c = load(CONF)
    if c.get('url'):
        print('Google Диск уже подключён. Проверяю связь.')
    else:
        try:
            url = input('Вставьте адрес программы Google (конец адреса /exec): ').strip()
        except EOFError:
            url = ''
        if not URL.fullmatch(url):
            stop('Адрес неверный. Верный адрес: https://script.google.com/macros/s/.../exec')
        c = {**c, 'url': url, 'key': c.get('key') or secrets.token_urlsafe(48)}
    try:
        ask(c, 'pair')
    except Bad as e:
        stop(f'Google Диск не подключён: {e}.')
    write(CONF, json.dumps(c))
    print('Google Диск подключён. Загружаю копии.')
    write(UNITS + '/kopii.service', SERVICE, 0o644)
    write(UNITS + '/kopii.timer', TIMER, 0o644)
    for a in (('daemon-reload',), ('enable', '--now', 'kopii.timer')):
        r = subprocess.run(['systemctl', *a], capture_output=True, text=True)
        if r.returncode:
            stop('Расписание не включено: ' + r.stderr.strip()[-300:])
    bad = work(False)
    print()
    status()
    if bad:
        stop('Есть ошибки. Пришлите снимок этого текста.')
    print('ГОТОВО. Копии загружаются каждый день в 04:30.')


def remove():
    subprocess.run(['systemctl', 'disable', '--now', 'kopii.timer'], capture_output=True)
    for f in (UNITS + '/kopii.timer', UNITS + '/kopii.service', CONF, STATE):
        if os.path.exists(f):
            os.unlink(f)
    subprocess.run(['systemctl', 'daemon-reload'], capture_output=True)
    print('ГОТОВО. Загрузка выключена. Копии на сервере и на Google Диске остались.')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace', line_buffering=True)
    cmd, args = (sys.argv[1:] or ['status'])[0], sys.argv[2:4]
    todo = {'install': install, 'now': now, 'daily': daily, 'status': status, 'list': listing, 'get': lambda: get(*args), 'add': lambda: change(True, *args[:1]), 'drop': lambda: change(False, *args[:1]), 'remove': remove}.get(cmd)
    if not todo:
        stop('Команды: install, now, status, list, get, add, drop, remove')
    if os.geteuid():
        stop('Введите команду с sudo: sudo kopii ' + cmd)
    os.umask(0o077)
    signal.signal(signal.SIGHUP, signal.SIG_IGN)  # связь с телефоном прервалась: работа идёт дальше
    try:
        todo()
    except Bad as e:
        stop(str(e)[:1].upper() + str(e)[1:] + '.')
