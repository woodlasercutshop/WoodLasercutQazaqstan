-- Магазин WoodLasercut Qazaqstan. Файл 3 из 3: напоминания и отправка уведомлений по расписанию.
-- Замените АДРЕС_ПРОЕКТА на адрес вашего проекта Supabase. Пример: https://abcd1234.supabase.co
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('wlc-reminders', '*/5 * * * *', $$
  select wlc.reminders();
  select net.http_post(url := 'АДРЕС_ПРОЕКТА/functions/v1/wlc', headers := '{"Content-Type":"application/json"}'::jsonb, body := '{"action":"flush"}'::jsonb);
$$);
