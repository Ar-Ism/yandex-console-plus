# Публикация в магазине Chrome

Расширение опубликовано 26 декабря 2026 года: https://chromewebstore.google.com/detail/oilinbimfjogffbklignliahffjbimgn

Новую версию отправляет `node scripts/store.mjs send` после `npm run build`, состояние проверки показывает `node scripts/store.mjs`. Нужен ключ служебного аккаунта Google в `~/.chrome-store/key.json`, в проект его не кладём. Ниже то, чем заполнена страница.

Архив для загрузки: `dist/chrome-web-store.zip`, его собирает `npm run build`. Название и короткое описание на двух языках лежат в `listing.json`, значки в `icons`.

У кого браузер на русском, увидит русскую страницу, остальные английскую. Подробное описание и скриншоты загружаются отдельно для каждого языка: он выбирается в списке вверху страницы.

## Страница расширения

**Название** и **краткое описание** магазин берёт из архива сам.

**Подробное описание, русский:**

```
Удобная консоль для разработчиков Яндекс Игр: понятные метрики, доход рядом с играми и аккуратное оформление.

• Список игр таблицей: доход, рост за неделю, игроки, рейтинги, отзывы, тесты и акции. Столбцы, фильтры и сортировка на выбор.
• Уведомления: новые отзывы, решения по тестам, акции, изменения рейтинга и статуса в одной ленте.
• Доход: за месяц, 3 месяца, год или по дням. Перед снимком экрана суммы можно скрыть.
• Метрики: главные числа, графики и сравнение с прошлым периодом.
• Быстрые действия: скопировать ID или ссылку, открыть игру в каталоге.
• Светлая и тёмная тема. Обычный вид консоли возвращается одним нажатием.

Расширение работает только на страницах консоли и никуда не отправляет ваши данные. Для работы нужен аккаунт разработчика Яндекс Игр.

Неофициальное расширение. Не связано с Яндексом и не одобрено им. Исходный код открыт: https://github.com/Ar-Ism/yandex-console-plus
```

**Подробное описание, английский:**

```
A more convenient console for Yandex Games developers: clear metrics, revenue next to your games and a cleaner look.

• Games as a table: revenue, weekly growth, players, ratings, reviews, tests and promos. Choose your own columns, filters and sorting.
• Notifications: new reviews, test decisions, promos, rating and status changes in one feed.
• Revenue: by month, 3 months, year or day. Hide the amounts before taking a screenshot.
• Metrics: key numbers, charts and comparison with the previous period.
• Quick actions: copy the ID or link, open the game in the catalog.
• Light and dark theme. Switch back to the original console look in one click.

The extension works only on the console pages and never sends your data anywhere. A Yandex Games developer account is required.

Unofficial extension. Not affiliated with or endorsed by Yandex. Open source: https://github.com/Ar-Ism/yandex-console-plus
```

| Поле | Что указать |
|---|---|
| Категория | Инструменты разработчика |
| Языки | Английский (основной) и русский |
| Значок магазина | `icons/128.png` |
| Скриншоты | по пять из `screenshots/ru` и `screenshots/en`, по порядку |
| Маленькая обложка | `promo-440x280.png` |
| Большая обложка | `promo-1400x560.png` |
| Сайт | https://github.com/Ar-Ism/yandex-console-plus |
| Поддержка | https://github.com/Ar-Ism/yandex-console-plus/issues |

## Конфиденциальность

**Единственное назначение:**

```
Улучшает вид консоли разработчика Яндекс Игр: показывает метрики, доход и уведомления об играх в удобной форме.
```

**Зачем доступ к сайтам games.yandex.ru и games.yandex.com:**

```
Расширение меняет оформление страниц консоли https://games.yandex.ru/console/ и https://games.yandex.com/console/ и показывает на них данные, которые консоль уже отдаёт вошедшему разработчику. На других сайтах оно только показывает окошко настроек по нажатию на значок.
```

**Зачем activeTab:**

```
По нажатию на значок расширение показывает поверх открытой страницы небольшое окошко: кнопка «Открыть консоль» и переключатели настроек. Доступ к вкладке нужен только в момент нажатия. Содержимое страницы не читается.
```

**Зачем scripting:**

```
Нужно, чтобы по нажатию на значок показать в текущей вкладке окошко с настройками. Выполняется только файл panel.js из самого расширения.
```

- **Удалённый код:** нет, не используется.
- **Какие данные обрабатываются:** отметить «Финансовая и платёжная информация» (доход игр) и «Содержание сайтов» (метрики и отзывы). Они не покидают браузер, но магазин просит указывать и такие.
- **Три подтверждения внизу:** отметить все. Данные не продаются, не используются не по назначению и не нужны для оценки платёжеспособности.
- **Политика конфиденциальности:** https://github.com/Ar-Ism/yandex-console-plus/blob/main/PRIVACY.md

## Доступ для проверяющих

Консоль открывается только разработчикам, поэтому в инструкции для проверки:

```
The extension works only on https://games.yandex.ru/console/ and https://games.yandex.com/console/ and requires a Yandex Games developer account. Screenshots show every feature with demo data. To check it, sign in to the console: the games list, the metrics page and the notification bell in the header are restyled by the extension. No data leaves the browser. Source code: https://github.com/Ar-Ism/yandex-console-plus
```

## Распространение

Бесплатно, видимость «Открытый доступ», все регионы.
