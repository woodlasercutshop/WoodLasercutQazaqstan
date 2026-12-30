# WoodLasercut Qazaqstan на домашнем сервере

Ветка содержит только программу установки. Код магазина находится в ветке `main`.

Нужны Ubuntu и Tailscale. Supabase нужен один раз: программа копирует из него данные.

## Установка

```
sudo curl -fsSL https://raw.githubusercontent.com/woodlasercutshop/WoodLasercutQazaqstan/home-server/wlc.py -o /usr/local/bin/wlc && sudo python3 /usr/local/bin/wlc install
```

## Команды

- `sudo wlc status`: адрес и состояние.
- `sudo wlc move`: перенос данных из Supabase.
- `sudo wlc open`: магазин открыт для всех покупателей.
- `sudo wlc close`: магазин закрыт и отвечает 503. Другие приложения порта работают.
- `sudo wlc developer`: новый номер или пароль разработчика.
- `sudo wlc ai`: ключ ИИ.
- `sudo wlc update`: новая версия сейчас.
- `sudo wlc backup`, `sudo wlc backups`, `sudo wlc restore КОПИЯ`: копии данных.
- `sudo wlc remove`: удаление магазина. Данные и копии остаются. Адреса других приложений остаются.

## Как это работает

- Адрес открывает Tailscale: порт 10000. Порт общий: у каждого приложения свой путь. Магазин занимает путь «/».
- Сервер `home.mjs` раздаёт страницы и фото, отправляет уведомления и напоминания, создаёт файл цен для Kaspi.
- База PostgreSQL `wlc` принимает только пользователя `wlc` этого ноутбука.
- Фото: `/var/lib/wlc/photos`. Копии: `/var/backups/wlc`, каждый день в 03:40, хранятся 30 копий.
- Новая версия из ветки `main` ставится каждые 30 минут. Если она не работает, старая возвращается.

`home.mjs` собран из `src/home.mjs` и библиотеки postgres 3.4.7 (лицензия Unlicense):
`esbuild src/home.mjs --bundle --platform=node --format=esm --target=node20 --charset=utf8 --outfile=home.mjs`. После сборки обновите `HOME_SHA` в `wlc.py`.
