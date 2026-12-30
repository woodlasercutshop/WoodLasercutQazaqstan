#!/usr/bin/python3
"""Магазин WoodLasercut Qazaqstan полностью на домашнем сервере (Ubuntu + Tailscale).

  sudo wlc install              поставить магазин и перенести данные
  sudo wlc status               адрес и состояние
  sudo wlc move                 перенести данные из Supabase
  sudo wlc open                 открыть магазин для всех покупателей
  sudo wlc close                закрыть магазин: он отвечает 503, другие приложения работают
  sudo wlc developer            новый номер или пароль разработчика
  sudo wlc ai                   ключ ИИ
  sudo wlc update               взять новую версию сейчас
  sudo wlc backup               сделать копию сейчас
  sudo wlc backups              список копий
  sudo wlc restore [копия]      вернуть данные из копии
  sudo wlc remove               убрать магазин, данные и копии остаются

Страницы, база и фото работают на этом ноутбуке. База принимает подключения только
с этого ноутбука. Пароля у базы нет: доступ есть только у системного пользователя wlc.
Другие сайты сервера программа не меняет.
"""
import builtins, datetime, getpass, hashlib, io, json, os, pwd, re, shutil, signal, socket, subprocess, sys, tarfile, time, urllib.error, urllib.parse, urllib.request

APP = 'WoodLasercutQazaqstan'
SRC = f'https://codeload.github.com/woodlasercutshop/{APP}/tar.gz/refs/heads/main'
BIN = '/usr/local/bin/wlc'
STATE = '/var/lib/wlc-new'              # новая версия, создаёт systemd (StateDirectory)
UNIT = '/etc/systemd/system/wlc-update'
RAW = f'https://raw.githubusercontent.com/woodlasercutshop/{APP}/home-server/home.mjs'
HOME_SHA = 'b438cda603dc485411ef392bdbaf9340d4c5673aaa7833fb82da95f7aeff0e9a'
LIB, DATA, COPIES = '/usr/local/lib/wlc', '/var/lib/wlc', '/var/backups/wlc'
SOCK, ENV = '/run/wlc/http.sock', '/etc/wlc.env'
OLD = 'https://diolhyjjjkvzlnxosvpb.supabase.co'       # прежний сервер: только для команды move
OLD_KEY = 'sb_publishable_H8IQTCIM6fjS68jElRstng_bqMXc_MR'  # открытый ключ, он уже стоит в config.js сайта
KEEP = 30                               # сколько копий хранить
PORTS = (10000, 8443, 443)              # Tailscale открывает для всех только эти порты. Порт 10000 общий: у каждого приложения свой путь
CLOSED = DATA + '/closed'               # есть файл: магазин отвечает 503
OK_PATH = re.compile(r'^(?!(?:server|supabase|tools)/)(?:[\w-]+/)*[\w-][\w.-]*\.(?:html|js|css|json|webmanifest|woff2|png|jpe?g|webp|avif|svg|ico|gif|mp4|txt|pdf)$')
CORE = ('server/schema.sql',)
MAX_FILE, MAX_ALL = 6 << 20, 160 << 20

SERVICE = f"""[Unit]
Description=WoodLasercut Qazaqstan: new version from GitHub
Wants=network-online.target
After=network-online.target

[Service]
Type=oneshot
ExecStart=/usr/bin/python3 -I {BIN} fetch
ExecStartPost=+/usr/bin/python3 -I {BIN} apply
DynamicUser=yes
StateDirectory=wlc-new
UMask=0022
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateDevices=yes
CapabilityBoundingSet=
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
MemoryMax=600M
TimeoutStartSec=600
"""
TIMER = """[Unit]
Description=WoodLasercut Qazaqstan: check for a new version

[Timer]
OnBootSec=2min
OnUnitActiveSec=30min
RandomizedDelaySec=60

[Install]
WantedBy=timers.target
"""
APP_UNIT = """[Unit]
Description=WoodLasercut Qazaqstan: application server
Wants=postgresql.service
After=postgresql.service
StartLimitIntervalSec=0

[Service]
User=wlc
Group=wlc
ExecStart=/usr/bin/node {LIB}/home.mjs
EnvironmentFile=-/etc/wlc.env
Environment=NODE_ENV=production WLC_SOCK={SOCK} WLC_FILES={DATA}/photos WLC_SRV={LIB}/srv/current WLC_PGPORT=@PORT@
Restart=always
RestartSec=3
RuntimeDirectory=wlc
RuntimeDirectoryMode=0750
StateDirectory=wlc
StateDirectoryMode=0700
UMask=0077
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
RestrictNamespaces=yes
LockPersonality=yes
CapabilityBoundingSet=
MemoryMax=700M

[Install]
WantedBy=multi-user.target
""".replace('{LIB}', LIB).replace('{SOCK}', SOCK).replace('{DATA}', DATA)
COPY_UNIT = f"""[Unit]
Description=WoodLasercut Qazaqstan: daily copy of data
After=postgresql.service

[Service]
Type=oneshot
ExecStart=/usr/bin/python3 -I {BIN} backup
Nice=10
"""
COPY_TIMER = """[Unit]
Description=WoodLasercut Qazaqstan: daily copy of data

[Timer]
OnCalendar=*-*-* 03:40:00 Asia/Almaty
Persistent=true

[Install]
WantedBy=timers.target
"""


def print(*a, **k):
    try:
        builtins.print(*a, **k)
    except OSError:
        pass


def stop(text):
    print('\nСТОП. ' + text)
    sys.exit(1)


def run(*a, check=True, env=None):
    r = subprocess.run(a, stdin=subprocess.DEVNULL, capture_output=True, text=True, env={**os.environ, **(env or {})})
    if check and r.returncode:
        stop(f'Команда не сработала: {" ".join(a)}\n{(r.stderr or r.stdout).strip()[-600:]}')
    return r.stdout


# ---------- загрузка файлов (без прав root, запускает systemd) ----------
def fetch():
    os.umask(0o022)
    tag_file = STATE + '/etag'
    tag = open(tag_file).read() if os.path.exists(tag_file) and os.path.exists(STATE + '/next') else ''
    req = urllib.request.Request(SRC, headers={'User-Agent': 'home-apps', **({'If-None-Match': tag} if tag else {})})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            data, new = r.read(MAX_ALL + 1), r.headers.get('ETag', '')
    except urllib.error.HTTPError as e:
        if e.code != 304:
            raise
        return print('Версия не изменилась.')
    if len(data) > MAX_ALL:
        raise SystemExit('Архив слишком большой.')
    files, total = {}, 0
    with tarfile.open(fileobj=io.BytesIO(data), mode='r:gz') as t:
        for m in t:
            name = m.name.partition('/')[2]
            if not m.isreg() or not (OK_PATH.match(name) or name in CORE):
                continue
            total += m.size
            if m.size > MAX_FILE or total > MAX_ALL:
                raise SystemExit('Файл слишком большой: ' + name)
            files[name] = t.extractfile(m).read()
    need = ('index.html', 'sw.js', 'manifest.webmanifest', 'js/app.js', 'js/api.js', 'js/protect.js', 'css/app.css', *CORE)
    bad = [n for n in need if not files.get(n)]
    if bad:
        raise SystemExit('В новой версии нет файлов: ' + ', '.join(bad) + '. Старая версия осталась.')
    files.pop('config.js', None)         # настройки сервера даёт home.mjs
    ver = time.strftime('%Y%m%d-%H%M%S', time.gmtime())
    top = f'{STATE}/srv/{ver}'
    shutil.rmtree(top, ignore_errors=True)
    for name, body in files.items():
        p = f'{top}/' + (name[7:] if name in CORE else 'www/' + name)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, 'wb') as f:
            f.write(body)
    with open(tag_file, 'w') as f:
        f.write(new)
    with open(STATE + '/next', 'w') as f:
        f.write(ver)
    print(f'Загружена версия {ver}. Файлов: {len(files)}.')


def point(link, target):
    """Заменяет ссылку без перерыва."""
    tmp = link + '.new'
    if os.path.lexists(tmp):
        os.unlink(tmp)
    os.symlink(target, tmp)
    os.replace(tmp, link)


def http(path='/health', body=None):
    """Запрос к серверу магазина через файл-сокет."""
    try:
        with socket.socket(socket.AF_UNIX) as c:
            c.settimeout(60)
            c.connect(SOCK)
            data = b'' if body is None else json.dumps(body).encode()
            c.sendall(f'{"GET" if body is None else "POST"} {path} HTTP/1.0\r\nHost: home\r\nConnection: close\r\nX-Wlc-Local: 1\r\nContent-Type: application/json\r\n'
                      f'Content-Length: {len(data)}\r\n\r\n'.encode() + data)
            out = b''
            while d := c.recv(65536):
                out += d
        head, _, text = out.partition(b'\r\n\r\n')
        return text if b' 200 ' in head.split(b'\r\n')[0] else b''
    except OSError:
        return b''


def api(a, p=None, t=None):
    """Действие магазина на этом сервере."""
    try:
        return json.loads(http(f'/{APP}/api', {'a': a, 't': t, 'p': p or {}}) or b'{"error":"server"}')
    except ValueError:
        return {'error': 'server'}


def healthy(wait=60):
    end = time.time() + wait
    while time.time() < end:
        if b'"ok":true' in http() and 'products' in api('catalog') and b'js/protect.js' in http(f'/{APP}/'):
            return True
        if run('systemctl', 'show', 'wlc.service', '-p', 'NRestarts', '--value', check=False).strip() not in ('', '0', '1'):
            return False                # сервер падает снова и снова
        time.sleep(1)
    return False


def apply():
    """Ставит загруженную версию: сервер, база, страницы. Если сервер не отвечает, возвращает старую версию."""
    if not os.path.exists(STATE + '/next') or not os.path.exists(LIB + '/home.mjs'):
        return
    ver = open(STATE + '/next').read().strip()
    if not re.fullmatch(r'\d{8}-\d{6}', ver):
        raise SystemExit('Неверный номер версии.')
    srv, cur = LIB + '/srv', LIB + '/srv/current'
    old = os.readlink(cur) if os.path.islink(cur) else ''
    if old == ver:
        return
    os.makedirs(srv, exist_ok=True)
    if old != ver:
        shutil.rmtree(f'{srv}/{ver}', ignore_errors=True)
        shutil.copytree(f'{STATE}/srv/{ver}', f'{srv}/{ver}')
        same = old and open(f'{srv}/{old}/schema.sql', 'rb').read() == open(f'{srv}/{ver}/schema.sql', 'rb').read()
        if old and not same:
            backup('до обновления')
        point(cur, ver)
    run('systemctl', 'restart', 'wlc.service')
    if not healthy():
        log = run('journalctl', '-u', 'wlc.service', '-n', '8', '-o', 'cat', '--no-pager', check=False)
        if old and old != ver:
            point(cur, old)
            run('systemctl', 'restart', 'wlc.service')
            shutil.rmtree(f'{srv}/{ver}', ignore_errors=True)
            os.unlink(STATE + '/next')
            raise SystemExit(f'Новая версия не работает. Вернул старую.\n{log}')
        raise SystemExit(f'Сервер приложения не отвечает.\n{log}')
    for d in (STATE + '/srv', srv):
        names = sorted(x for x in os.listdir(d) if re.fullmatch(r'\d{8}-\d{6}', x))
        for x in names[:-2]:
            if x != ver:
                shutil.rmtree(f'{d}/{x}', ignore_errors=True)
    print(f'Версия {ver} работает.')


# ---------- база и копии ----------
def pg_port():
    """Порт запущенной базы Ubuntu. Основной порт 5432 берём первым."""
    rows = [r.split() for r in run('pg_lsclusters', '-h', check=False).splitlines()]
    ports = sorted((int(r[2]) for r in rows if len(r) > 3 and r[3].startswith('online')), key=lambda p: (p != 5432, p))
    return ports[0] if ports else None


def unit_port():
    m = re.search(r'WLC_PGPORT=(\d+)', open('/etc/systemd/system/wlc.service').read()) if os.path.exists('/etc/systemd/system/wlc.service') else None
    return m.group(1) if m else stop('Магазин не стоит. Введите: sudo wlc install')


def as_user(user, *a, **k):
    return subprocess.run(['runuser', '-u', user, '--', *a], cwd='/', capture_output=True, **k)


def sql(text, user='wlc', db='wlc', port=None, **v):
    """Запрос к базе. Значения идут отдельно от текста запроса."""
    args = [x for k, val in v.items() for x in ('-v', f'{k}={val}')]
    r = as_user(user, 'psql', '-XqAt', '-p', str(port or unit_port()), '-d', db, '-v', 'ON_ERROR_STOP=1', *args, '-f', '-', input=text.encode())
    if r.returncode:
        err = re.sub(r'^.*?ERROR:\s*', '', r.stderr.decode(errors='replace').strip(), flags=re.S).splitlines()
        stop('База: ' + (err[0] if err else 'ошибка'))
    return r.stdout.decode().strip()


def phone(t):
    d = re.sub(r'\D', '', t)
    d = '7' + d[-10:] if len(d) in (10, 11) and (len(d) == 10 or d[0] in '78') else ''
    return d or stop('Проверьте номер телефона: ' + t)


def link_tree(a, b):
    """Копия папки фото. Фото не меняются, поэтому копия не занимает место второй раз."""
    def one(x, y):
        try:
            os.link(x, y)
        except OSError:
            shutil.copy2(x, y)
    shutil.copytree(a, b, copy_function=one, ignore=shutil.ignore_patterns('*.tmp'))


def backup(why=''):
    os.makedirs(COPIES, exist_ok=True)
    os.chmod(COPIES, 0o700)
    while True:
        name = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5))).strftime('%Y-%m-%d_%H-%M-%S')
        if not os.path.exists(f'{COPIES}/{name}') and not os.path.exists(f'{COPIES}/.{name}'):
            break
        time.sleep(0.3)
    tmp, port = f'{COPIES}/.{name}', unit_port()
    os.mkdir(tmp, 0o700)
    os.umask(0o077)
    with open(tmp + '/base.dump', 'wb') as f:
        r = subprocess.run(['runuser', '-u', 'wlc', '--', 'pg_dump', '-p', port, '-d', 'wlc', '-Fc'], cwd='/', stdout=f, stderr=subprocess.PIPE)
        f.flush()
        os.fsync(f.fileno())
    ok = r.returncode == 0 and subprocess.run(['pg_restore', '-l', tmp + '/base.dump'], capture_output=True).returncode == 0
    if not ok:
        shutil.rmtree(tmp)
        stop('Копия не сделана: ' + r.stderr.decode(errors='replace')[-300:])
    if os.path.isdir(DATA + '/photos'):
        link_tree(DATA + '/photos', tmp + '/photos')
    if why:
        open(tmp + '/why.txt', 'w').write(why)
    os.rename(tmp, f'{COPIES}/{name}')
    for x in copies()[KEEP:]:
        shutil.rmtree(f'{COPIES}/{x}')
    os.umask(0o022)
    print(f'Копия готова: {name}')
    return name


def copies():
    """Готовые копии, новые первыми."""
    return sorted((x for x in (os.listdir(COPIES) if os.path.isdir(COPIES) else []) if re.fullmatch(r'\d{4}-\d\d-\d\d_\d\d-\d\d-\d\d', x)), reverse=True)


def backups():
    for x in copies() or stop('Копий ещё нет. Введите: sudo wlc backup'):
        why = open(f'{COPIES}/{x}/why.txt').read() if os.path.exists(f'{COPIES}/{x}/why.txt') else ''
        print(f'{x}  {os.path.getsize(f"{COPIES}/{x}/base.dump") / 1024:.0f} КБ  {why}'.rstrip())


def restore(which=''):
    port = unit_port()
    src = which if which.startswith('/') else f'{COPIES}/{which or (copies() or [stop("Копий нет.")])[0]}'
    if not os.path.isfile(src + '/base.dump'):
        stop('Нет такой копии. Введите: sudo wlc backups')
    print('1/4 Сохраняю нынешние данные')
    backup('до восстановления')
    print('2/4 Читаю копию ' + os.path.basename(src))
    sql('drop database if exists wlc_new;', 'postgres', 'postgres', port)
    sql('create database wlc_new owner wlc template template0;', 'postgres', 'postgres', port)
    with open(src + '/base.dump', 'rb') as f:
        r = subprocess.run(['runuser', '-u', 'wlc', '--', 'pg_restore', '-p', port, '-d', 'wlc_new', '--no-owner', '--exit-on-error'], cwd='/', stdin=f, capture_output=True)
    if r.returncode:
        sql('drop database if exists wlc_new;', 'postgres', 'postgres', port)
        stop('Копия не читается. Данные не изменены.\n' + r.stderr.decode(errors='replace')[-300:])
    new = DATA + '/photos.new'
    shutil.rmtree(new, ignore_errors=True)
    if os.path.isdir(src + '/photos'):
        link_tree(src + '/photos', new)
    else:
        os.mkdir(new)
    u = pwd.getpwnam('wlc')
    for d, _, names in os.walk(new):
        for p in (d, *(os.path.join(d, n) for n in names)):
            os.chown(p, u.pw_uid, u.pw_gid)
    print('3/4 Меняю данные')
    run('systemctl', 'stop', 'wlc.service')
    sql("select pg_terminate_backend(pid) from pg_stat_activity where datname = 'wlc';", 'postgres', 'postgres', port)
    sql('drop database if exists wlc_old;', 'postgres', 'postgres', port)
    sql('begin; alter database wlc rename to wlc_old; alter database wlc_new rename to wlc; commit;', 'postgres', 'postgres', port)
    sql('revoke all on database wlc from public;', 'postgres', 'postgres', port)
    if os.path.isdir(DATA + '/photos'):
        shutil.rmtree(DATA + '/photos')
    os.rename(new, DATA + '/photos')
    print('4/4 Запускаю сервер')
    run('systemctl', 'start', 'wlc.service')
    if not healthy():
        stop('Сервер не отвечает после восстановления. Пришлите снимок этого текста.')
    sql('drop database if exists wlc_old;', 'postgres', 'postgres', port)
    print('ГОТОВО. Данные восстановлены.')


def packages():
    """Ставит базу и Node.js из Ubuntu, если их ещё нет."""
    need = []
    if not shutil.which('pg_lsclusters') or not pg_port():
        need.append('postgresql')
    v = run('/usr/bin/node', '--version', check=False) if os.path.exists('/usr/bin/node') else ''
    if not v:
        need.append('nodejs')
    if need:
        print('    Ставлю из Ubuntu: ' + ', '.join(need) + '. Это занимает несколько минут.', flush=True)
        env = {'DEBIAN_FRONTEND': 'noninteractive', 'NEEDRESTART_SUSPEND': '1', 'LC_ALL': 'C.UTF-8'}
        lock = ('-o', 'DPkg::Lock::Timeout=600', '-qq')
        run('dpkg', '--configure', '-a', env=env, check=False)
        run('apt-get', *lock, 'update', env=env, check=False)
        run('apt-get', *lock, 'install', '-y', '--no-install-recommends', *need, env=env)
    v = run('/usr/bin/node', '--version')
    if int(re.match(r'v(\d+)', v).group(1)) < 20:
        stop('Нужен Node.js 20 или новее. На сервере стоит ' + v.strip())
    for _ in range(30):
        if pg_port():
            return pg_port()
        time.sleep(1)
    stop('База PostgreSQL не запустилась. Пришлите снимок ответа команды: pg_lsclusters')


def base(port):
    """Системный пользователь, роль и база. Повторный запуск ничего не портит."""
    try:
        pwd.getpwnam('wlc')
    except KeyError:
        run('useradd', '--system', '--user-group', '--no-create-home', '--home-dir', DATA, '--shell', '/usr/sbin/nologin', 'wlc')
    q = lambda t: sql(t, 'postgres', 'postgres', port)
    if not q("select 1 from pg_roles where rolname = 'wlc';"):
        q('create role wlc login;')
    if not q("select 1 from pg_database where datname = 'wlc';"):
        q("create database wlc owner wlc encoding 'UTF8' template template0;")
    q('revoke all on database wlc from public;')


def tty(text, secret=False):
    """Вопрос на экране. Пароль экран не показывает."""
    try:
        return (getpass.getpass(text) if secret else input(text)).strip()
    except EOFError:
        return ''


def set_dev(num, pw):
    # Пароль идёт в psql через поток ввода: список программ сервера его не показывает.
    q = lambda v: "'" + v.replace("'", "''") + "'"
    r = sql(f'set standard_conforming_strings = on; select wlc.set_developer({q(num)}, {q(pw)});')
    if not r.startswith('Готово'):
        stop(r)


def developer():
    num = phone(tty('Номер разработчика: '))
    pw = tty('Новый пароль, от 8 знаков (экран его не показывает): ', True)
    if pw != tty('Повторите пароль: ', True):
        stop('Пароли не совпадают. Ничего не изменено.')
    set_dev(num, pw)
    print('ГОТОВО. Войдите в магазин с этим номером и паролем.')


def ai():
    key = tty('Ключ ANTHROPIC_API_KEY (экран его не показывает): ', True)
    if not re.fullmatch(r'sk-ant-[\w-]{20,}', key):
        stop('Ключ имеет неверный вид. Ничего не изменено.')
    fd = os.open(ENV, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, 'w') as f:
        f.write(f'ANTHROPIC_API_KEY={key}\n')
    run('systemctl', 'restart', 'wlc.service')
    print('ГОТОВО. Ключ сохранён.')


# ---------- перенос из Supabase ----------
def old(path, body, raw=False):
    q = urllib.request.Request(OLD + path, json.dumps(body).encode() if body is not None else None, {'apikey': OLD_KEY, 'Content-Type': 'application/json', 'User-Agent': 'home-apps'})
    try:
        with urllib.request.urlopen(q, timeout=120) as r:
            data = r.read(200 << 20)
        return data if raw else json.loads(data)
    except (OSError, ValueError) as e:
        stop(f'Supabase не отвечает: {e}. Повторите команду: sudo wlc move')


def pick(d):
    """Данные для сравнения: таблицы без порядка строк и без даты изменения."""
    out = {}
    for k in ('customers', 'orders', 'requests', 'categories', 'products', 'promos', 'reviews', 'chats', 'messages'):
        rows = [{a: b for a, b in x.items() if a != 'updated_at'} for x in d.get(k) or []]
        out[k] = sorted(json.dumps(x, sort_keys=True, ensure_ascii=False) for x in rows)
    out['settings'] = [json.dumps(d.get('settings'), sort_keys=True, ensure_ascii=False)]
    return out


def move():
    """Копирует все данные магазина. В Supabase программа только читает."""
    mark = DATA + '/moved'
    unit_port()
    if os.path.exists(mark):
        stop('Данные уже перенесены. Повторный перенос может стереть новые данные.')
    if sql('select count(*) from wlc.orders;') != '0' or sql("select count(*) from wlc.users where role = 'customer';") != '0':
        stop('На сервере уже есть заказы или покупатели. Перенос остановлен.')
    print('Перенос данных из Supabase. Введите свой номер и пароль разработчика магазина.')
    num = phone(tty('Номер разработчика: '))
    pw = tty('Пароль (экран его не показывает): ', True)
    r = old('/rest/v1/rpc/wlc_api', {'a': 'login', 't': None, 'p': {'phone': num, 'password': pw, 'device': os.urandom(32).hex()}})
    if not r.get('token') or r['user']['role'] != 'developer':
        stop({'login': 'Номер или пароль неверный.', 'locked': 'Вход закрыт на 15 минут после 5 ошибок.'}.get(r.get('error'), 'Это не кабинет разработчика.') + ' Повторите: sudo wlc move')
    tok = r['token']
    ask_old = lambda a, p=None: old('/rest/v1/rpc/wlc_api', {'a': a, 't': tok, 'p': p or {}})
    try:
        print('1/4 Читаю данные')
        data, seller = ask_old('export'), (ask_old('seller') or {}).get('item')
        if data.get('app') != 'wlc':
            stop('Supabase не отдал данные. Повторите: sudo wlc move')
        kaspi = ask_old('kaspi_list').get('items') or []
        text = json.dumps(data, ensure_ascii=False)
        name = r'[0-9a-f-]{36}/[0-9a-f-]{36}\.(?:jpg|png|webp)'
        pub = re.escape(OLD) + r'/storage/v1/object/public/wlc-media/'
        media, priv = sorted(set(re.findall(pub + f'({name})', text))), sorted(set(re.findall(f'private:({name})', text)))
        print(f'2/4 Копирую фото: {len(media) + len(priv)}')
        u = pwd.getpwnam('wlc')
        for kind, names in (('media', media), ('private', priv)):
            for n in names:
                if kind == 'media':
                    body = old('/storage/v1/object/public/wlc-media/' + n, None, True)
                else:
                    link = old('/functions/v1/wlc', {'action': 'sign', 'token': tok, 'path': n}).get('url', '')
                    if not link.startswith(OLD + '/'):
                        stop('Supabase не отдал закрытое фото. Повторите: sudo wlc move')
                    body = old(link[len(OLD):], None, True)
                f = f'{DATA}/photos/{kind}/{n}'
                os.makedirs(os.path.dirname(f), 0o700, exist_ok=True)
                with open(f, 'wb') as h:
                    h.write(body)
                os.chmod(f, 0o600)
                os.chown(f, u.pw_uid, u.pw_gid)
                os.chown(os.path.dirname(f), u.pw_uid, u.pw_gid)
        data = json.loads(re.sub(pub + f'({name})', r'media/\1', text))
        if OLD in json.dumps(data):
            print('    Внимание: часть ссылок ведёт в Supabase. Пришлите снимок этого текста.')
    finally:
        ask_old('logout')
    print('3/4 Записываю данные')
    set_dev(num, pw)
    r = api('login', {'phone': num, 'password': pw})
    if not r.get('token'):
        stop('Вход на новом сервере не работает: ' + str(r.get('error')))
    tok2 = r['token']
    # Таблицы пустые: сервер принимает все строки, а не часть.
    sql('delete from wlc.promos; delete from wlc.products; delete from wlc.categories where parent is not null; delete from wlc.categories;')
    r = api('import', {'data': data, 'catalog': True}, tok2)
    if not r.get('ok'):
        stop('Данные не записаны: ' + str(r.get('error')))
    print('4/4 Сравниваю данные')
    a, b = pick(data), pick(api('export', None, tok2))
    api('logout', None, tok2)
    skip = {'requests'} if a['requests'] else set()   # открытые заявки на вход закрываются
    bad = [k for k in a if k not in skip and a[k] != b[k]] + [k for k in skip if len(a[k]) != len(b[k])]
    names = {'products': 'товары', 'categories': 'разделы', 'promos': 'акции', 'customers': 'покупатели', 'orders': 'заказы', 'requests': 'заявки', 'reviews': 'отзывы', 'chats': 'чаты', 'messages': 'сообщения', 'settings': 'настройки'}
    for k in a:
        if k != 'settings':
            print(f'    {names[k]}: {len(b[k])} из {len(a[k])}')
    if bad:
        stop('Данные отличаются: ' + ', '.join(names[k] for k in bad) + '. Не открывайте магазин. Пришлите снимок этого текста.')
    with open(mark, 'w') as f:
        f.write(time.strftime('%Y-%m-%d %H:%M:%S'))
    print('ГОТОВО. Все данные совпадают. Номер и пароль разработчика прежние.')
    if seller:
        print('Продавец: назначьте его снова. Меню → Продавец. Supabase не отдаёт его пароль.')
    if data.get('customers'):
        print('Покупатели: каждый покупатель создаёт пароль снова. Заказы сохранены.')
    if kaspi:
        print('Цены Kaspi: загрузите файл Kaspi снова и замените ссылку в кабинете Kaspi.')
    backup('после переноса')


# ---------- Tailscale ----------
def ts_json(*a):
    try:
        return json.loads(run('tailscale', *a, '--json') or '{}') or {}
    except ValueError:
        return {}


def ts_ready():
    exe = shutil.which('tailscale')
    if not exe:
        stop('Tailscale не найден на этом сервере.')
    if '/snap/' in exe or os.path.realpath(exe) == '/usr/bin/snap':
        stop('Tailscale стоит как snap. Он не раздаёт файлы. Пришлите снимок этого текста.')
    st = ts_json('status')
    if st.get('BackendState') != 'Running':
        stop('Tailscale не подключён. Введите: sudo tailscale up')
    return st['Self']['DNSName'].rstrip('.')


def ours(cfg):
    """Порт, на котором уже стоит магазин, и признак доступа для всех."""
    for hp, web in (cfg.get('Web') or {}).items():
        if (web.get('Handlers') or {}).get('/', {}).get('Proxy') == 'unix:' + SOCK:
            return int(hp.rpartition(':')[2]), bool((cfg.get('AllowFunnel') or {}).get(hp))
    return None, False


def shared(cfg, port):
    """Адреса порта: путь и программа. Открыт ли порт для всех."""
    out, public = {}, False
    for hp, web in (cfg.get('Web') or {}).items():
        if hp.endswith(f':{port}'):
            out.update({p.rstrip('/') or '/': h.get('Proxy') or h.get('Path') or '?' for p, h in (web.get('Handlers') or {}).items()})
            public = public or bool((cfg.get('AllowFunnel') or {}).get(hp))
    return out, public


def serve(port, want):
    """Ставит только свой путь «/». Открытый порт остаётся открытым, чужие пути не меняются."""
    for n in range(6):                  # другая программа может менять адреса в ту же секунду
        before, was = shared(ts_json('serve', 'status'), port)
        if before.get('/', 'unix:' + SOCK) != 'unix:' + SOCK:
            stop(f'Главный адрес порта {port} занимает другое приложение. Ничего не изменено. Пришлите снимок этого текста.')
        public = want or was
        r = subprocess.run(['tailscale', 'funnel' if public else 'serve', '--bg', '--yes', f'--https={port}', 'unix:' + SOCK], stdin=subprocess.DEVNULL, capture_output=True, text=True)
        if not r.returncode or 'etag mismatch' not in r.stdout + r.stderr:
            break
        time.sleep(1 + n / 2)
    after, now = shared(ts_json('serve', 'status'), port)
    if r.returncode or now != public or after.get('/') != 'unix:' + SOCK or any(after.get(p) != v for p, v in before.items()):
        stop('Tailscale не открыл адрес. Если ниже есть ссылка, откройте её. Потом повторите команду. Если ссылки нет, пришлите снимок.\n' + (r.stdout + r.stderr).strip()[-600:])


def listening():
    """Порты, которые уже слушают другие программы."""
    out = set()
    for f in ('/proc/net/tcp', '/proc/net/tcp6'):
        try:
            for line in open(f).readlines()[1:]:
                p = line.split()
                if p[3] == '0A':
                    out.add(int(p[1].rpartition(':')[2], 16))
        except OSError:
            pass
    return out


def answer(url):
    try:
        with urllib.request.urlopen(url, timeout=20) as r:
            if b'js/protect.js' not in r.read(100000):
                return 'страница не та'
        q = urllib.request.Request(url + 'api', b'{"a":"catalog","p":{}}', {'Content-Type': 'application/json'})
        with urllib.request.urlopen(q, timeout=20) as r:
            return b'"products"' in r.read(20 << 20) or 'сервер магазина не отвечает'
    except Exception as e:
        return str(e)


# ---------- команды ----------
def install():
    print('1/6 Проверяю Tailscale')
    host = ts_ready()
    cfg = ts_json('serve', 'status')
    port, _ = ours(cfg)
    if not port:                        # на общем порту уже есть другие приложения, а главный адрес свободен
        port = next((p for p in PORTS if shared(cfg, p)[0] and '/' not in shared(cfg, p)[0]), None)
    if not port:
        busy = listening() | {int(p) for p in (cfg.get('TCP') or {})}
        for fg in (cfg.get('Foreground') or {}).values():
            busy |= {int(p) for p in (fg.get('TCP') or {})}
        port = next((p for p in PORTS if p not in busy), None)
        if not port:
            stop('Порты 10000, 8443 и 443 заняты. Ничего не изменено. Пришлите снимок этого текста.')
    print('2/6 Готовлю программы', flush=True)
    if os.path.realpath(__file__) != BIN:
        shutil.copyfile(__file__, BIN)
    os.chmod(BIN, 0o755)
    db = packages()
    print('3/6 Готовлю базу')
    base(db)
    os.makedirs(LIB, exist_ok=True)
    if not os.path.exists(LIB + '/home.mjs') or hashlib.sha256(open(LIB + '/home.mjs', 'rb').read()).hexdigest() != HOME_SHA:
        try:
            with urllib.request.urlopen(RAW, timeout=60) as r:
                body = r.read(MAX_FILE)
        except OSError as e:
            stop(f'GitHub не отвечает: {e}. Повторите команду позже.')
        if hashlib.sha256(body).hexdigest() != HOME_SHA:
            stop('Файл сервера не совпал с проверенным. Повторите команду через 10 минут.')
        with open(LIB + '/home.mjs.new', 'wb') as f:
            f.write(body)
        os.replace(LIB + '/home.mjs.new', LIB + '/home.mjs')
    for name, text in (('wlc-update.service', SERVICE), ('wlc-update.timer', TIMER), ('wlc.service', APP_UNIT.replace('@PORT@', str(db))),
                       ('wlc-copy.service', COPY_UNIT), ('wlc-copy.timer', COPY_TIMER)):
        with open('/etc/systemd/system/' + name, 'w') as f:
            f.write(text)
        os.chmod('/etc/systemd/system/' + name, 0o644)
    run('systemctl', 'daemon-reload')
    print('4/6 Ставлю приложение с GitHub', flush=True)
    if not os.path.exists(LIB + '/srv/current') and os.path.exists(STATE + '/etag'):
        os.unlink(STATE + '/etag')       # первая версия хранила только страницы
    run('systemctl', 'enable', 'wlc.service')
    if os.path.exists(LIB + '/srv/current'):
        run('systemctl', 'restart', 'wlc.service')
    update()
    if not healthy():
        stop('Сервер приложения не отвечает. Введите: sudo journalctl -u wlc -n 20 --no-pager')
    run('systemctl', 'enable', '--now', 'wlc-update.timer', 'wlc-copy.timer')
    backup('после установки')
    print(f'5/6 Открываю адрес внутри Tailscale, порт {port}')
    if not ours(cfg)[0]:
        serve(port, False)
    print('6/6 Проверяю адрес. Первый раз это занимает до двух минут', flush=True)
    url, res, end = f'https://{host}:{port}/{APP}/', '', time.time() + 120
    while time.time() < end:
        res = os.path.exists(CLOSED) or answer(url)
        if res is True:
            break
        time.sleep(4)
    print()
    if res is not True:
        print(f'Адрес пока не отвечает: {res}\nПодождите 5 минут. Потом введите: sudo wlc status')
    status()
    if not os.path.exists(DATA + '/moved'):
        print()
        move()


def reach(on):
    """Открывает магазин или закрывает его. Закрытый магазин отвечает 503. Другие приложения порта работают дальше."""
    host = ts_ready()
    port, public = ours(ts_json('serve', 'status'))
    if not port:
        stop('Магазин не стоит. Введите: sudo wlc install')
    if on and not os.path.exists(DATA + '/moved'):
        stop('Сначала перенесите данные. Введите: sudo wlc move')
    if not on:
        with open(CLOSED, 'w') as f:
            f.write(time.strftime('%Y-%m-%d %H:%M:%S'))
        print('Магазин закрыт. Он показывает текст «Магазин временно закрыт».')
        print('Другие приложения работают. Открыть магазин: sudo wlc open')
        return
    if os.path.exists(CLOSED):
        os.unlink(CLOSED)
    if not public:
        serve(port, True)
    print('Магазин открыт для всех покупателей.')
    print(f'Адрес: https://{host}:{port}/{APP}/')
    if not public:
        print('Новый адрес начинает работать через 10 минут.')


def update():
    if subprocess.run(['systemctl', 'start', 'wlc-update.service']).returncode:
        log = run('journalctl', '-u', 'wlc-update.service', '-n', '6', '-o', 'cat', '--no-pager', check=False)
        stop('Загрузка не удалась.\n' + log)


def lid():
    r = run('systemd-analyze', 'cat-config', 'systemd/logind.conf', check=False)
    v = dict(re.findall(r'^\s*(HandleLidSwitch\w*)\s*=\s*(\S+)', r, re.M))
    return v.get('HandleLidSwitchExternalPower', v.get('HandleLidSwitch', 'suspend'))


def status():
    host = ts_ready()
    port, public = ours(ts_json('serve', 'status'))
    if not port:
        stop('Магазин не стоит. Введите: sudo wlc install')
    res = answer(f'https://{host}:{port}/{APP}/')
    timer = run('systemctl', 'is-active', 'wlc-update.timer', check=False).strip() == 'active'
    if os.path.exists(CLOSED):
        res = healthy(5) or 'сервер магазина не отвечает'
    print('ГОТОВО' if res is True else 'НЕ ОТВЕЧАЕТ: ' + str(res))
    print(f'Адрес:      https://{host}:{port}/{APP}/')
    print('Доступ:     ' + ('закрыт командой close. Открыть: sudo wlc open' if os.path.exists(CLOSED) else 'ОТКРЫТ ДЛЯ ВСЕХ' if public else 'только ваша сеть Tailscale'))
    print('Обновление: ' + ('само, каждые 30 минут' if timer else 'выключено'))
    last = (copies() or ['нет'])[0].replace('_', ' ').replace('-', ':', 9)
    last = re.sub(r'^(\d+):(\d+):(\d+) (\d+):(\d+):\d+$', r'\3.\2.\1 \4:\5', last)
    print('Данные:     ' + ('этот ноутбук, без Supabase' if os.path.exists(DATA + '/moved') else 'ещё не перенесены. Введите: sudo wlc move'))
    print('Копия:      каждый день, последняя ' + last)
    if sql("select count(*) from wlc.users where role = 'developer' and pass is not null;") == '0':
        print('Вход:       пароля разработчика ещё нет. Введите: sudo wlc developer')
    if lid() != 'ignore':
        print('Внимание:   ноутбук может уснуть с закрытой крышкой. Не закрывайте крышку.')


def remove():
    if os.path.exists('/etc/systemd/system/wlc.service') and pg_port():
        backup('до удаления')
    port, public = ours(ts_json('serve', 'status')) if shutil.which('tailscale') else (None, False)
    if port:                            # убираем только свой путь, другие приложения порта остаются
        before = shared(ts_json('serve', 'status'), port)[0]
        run('tailscale', 'funnel' if public else 'serve', '--yes', f'--https={port}', '--set-path=/', 'off')
        after, now = shared(ts_json('serve', 'status'), port)
        if any(after.get(p) != v for p, v in before.items() if p != '/') or (after and now != public):
            print('ВНИМАНИЕ: адреса других приложений изменились. Пришлите снимок этого текста.')
    for u in ('wlc-update.timer', 'wlc-copy.timer', 'wlc-update.service', 'wlc.service'):
        run('systemctl', 'disable', '--now', u, check=False)
    for u in ('wlc-update.service', 'wlc-update.timer', 'wlc-copy.service', 'wlc-copy.timer', 'wlc.service'):
        if os.path.exists('/etc/systemd/system/' + u):
            os.unlink('/etc/systemd/system/' + u)
    run('systemctl', 'daemon-reload')
    real = os.path.realpath(STATE)
    if real in ('/var/lib/wlc-new', '/var/lib/private/wlc-new') and os.path.isdir(real):
        shutil.rmtree(real)
    if os.path.islink(STATE):
        os.unlink(STATE)
    shutil.rmtree(LIB, ignore_errors=True)
    if os.path.exists(BIN):
        os.unlink(BIN)
    for f in (ENV, CLOSED):
        if os.path.exists(f):
            os.unlink(f)
    print('Приложение убрано.')
    print(f'Данные остались: база wlc, фото в {DATA}, копии в {COPIES}.')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace', line_buffering=True)
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'status'
    todo = {'install': install, 'status': status, 'remove': remove, 'fetch': fetch, 'apply': apply, 'move': move, 'developer': developer, 'ai': ai, 'open': lambda: reach(True), 'close': lambda: reach(False),
            'backup': backup, 'backups': backups, 'restore': restore, 'update': lambda: (update(), status())}.get(cmd)
    if not todo:
        stop('Команды: install, status, move, open, close, developer, ai, update, backup, backups, restore, remove')
    if cmd != 'fetch' and os.geteuid():
        stop('Введите команду с sudo: sudo wlc ' + cmd)
    os.umask(0o022)
    signal.signal(signal.SIGHUP, signal.SIG_IGN)  # связь с телефоном прервалась: работа идёт дальше
    todo(*sys.argv[2:3])
