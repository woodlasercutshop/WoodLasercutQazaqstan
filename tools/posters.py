# Плакаты раздела «Инструкция и FAQ»: 1080×1350. Нужен weasyprint и pdftoppm. Запуск: python posters.py папка-магазина
import sys, os, subprocess, tempfile
from weasyprint import HTML
R = os.path.abspath(sys.argv[1]); os.makedirs(R + '/posters', exist_ok=True)
T = {
 'order': (('Как купить изделие', ['Откройте товар.', 'Нажмите «В корзину».', 'Отправьте заказ.', 'Дождитесь ответа магазина.', 'Оплатите заказ через Kaspi.']), ('Бұйымды қалай сатып аламын', ['Тауарды ашыңыз.', '«Себетке» түймесін басыңыз.', 'Тапсырысты жіберіңіз.', 'Дүкеннің жауабын күтіңіз.', 'Тапсырысты Kaspi арқылы төлеңіз.'])),
 'pay': (('Как оплатить заказ', ['Откройте подтверждённый заказ.', 'Нажмите «Оплатить в Kaspi».', 'Проверьте имя получателя.', 'Приложите чек.', 'Нажмите «Я оплатил».']), ('Тапсырысты қалай төлеймін', ['Расталған тапсырысты ашыңыз.', '«Kaspi арқылы төлеу» түймесін басыңыз.', 'Алушының атын тексеріңіз.', 'Чекті қосыңыз.', '«Мен төледім» түймесін басыңыз.'])),
 'custom': (('Изделие по вашему эскизу', ['Откройте «Изделие на заказ».', 'Укажите размеры и материал.', 'Напишите текст гравировки.', 'Приложите фото или эскиз.', 'Магазин назовёт цену.']), ('Сіздің эскизіңіз бойынша бұйым', ['«Тапсырыс беру» бөлімін ашыңыз.', 'Өлшемі мен материалын көрсетіңіз.', 'Ою мәтінін жазыңыз.', 'Фото немесе эскиз қосыңыз.', 'Дүкен бағасын айтады.'])),
 'install': (('Установите магазин на телефон', ['Android: откройте магазин в Chrome.', 'Нажмите «Установить приложение».', 'iPhone: откройте магазин в Safari.', 'Нажмите «Поделиться».', 'Нажмите «На экран Домой».']), ('Дүкенді телефонға орнатыңыз', ['Android: дүкенді Chrome арқылы ашыңыз.', '«Қосымшаны орнату» түймесін басыңыз.', 'iPhone: дүкенді Safari арқылы ашыңыз.', '«Бөлісу» түймесін басыңыз.', '«Басты экранға» жолын басыңыз.'])),
}
for k, v in T.items():
    for l, (h, st) in zip(('ru', 'kk'), v):
        t = f'''<style>@page{{size:1080px 1350px;margin:0}}body{{margin:0;width:1080px;height:1350px;background:#14100d url(images/hero/base-tall.webp) 0 -374px/1080px auto no-repeat;color:#fff6e2;font:36px "Golos Text"}}
        .t{{position:absolute;inset:0 0 auto;height:1350px;background:linear-gradient(#171310 0,#171310f2 46%,#17131000 64%)}}.h{{position:absolute;left:72px;top:56px}}.h img{{height:84px;vertical-align:middle;margin-right:20px}}.h b{{font:700 34px Montserrat;color:#ffd84a}}
        h1{{margin:0 0 22px;font:700 60px/1.12 Montserrat;color:#ffc62e}}ol{{margin:0;padding:0;list-style:none}}li{{border-top:2px solid #f6a21c88;padding:11px 0;line-height:46px}}li b{{display:inline-block;width:64px;font:700 36px Montserrat;color:#ff9d1c}}.q{{position:absolute;left:72px;top:168px;width:936px}}.g{{position:absolute;left:0;bottom:0;width:1080px;height:14px;background:linear-gradient(90deg,#c98518,#ffd84a 40%,#ff9d1c)}}</style>
        <div class=t></div><div class=h><img src="icons/logo-head.webp"><b>WoodLasercut Qazaqstan</b></div><div class=q><h1>{h}</h1><ol>{''.join(f'<li><b>{i+1}</b>{x}</li>' for i, x in enumerate(st))}</ol></div><div class=g></div>'''
        with tempfile.NamedTemporaryFile(suffix='.pdf') as p: HTML(string=t, base_url=R + '/').write_pdf(p.name); subprocess.run(['pdftoppm', '-png', '-r', '96', '-singlefile', p.name, f'{R}/posters/{k}-{l}'], check=True)
