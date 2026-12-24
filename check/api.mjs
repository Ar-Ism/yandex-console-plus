// Придуманные игры и ответы консоли. Здесь нет ни одной настоящей игры и ни одной настоящей цифры.
const NAMES = ['Пекарня у моря', 'Башня из кубиков: большая стройка и весёлые соседи', 'Котики на ферме', 'Гонки по крышам', 'Слова и буквы', 'Остров мастеров', 'Пузыри: новый год', 'Лесной отряд', 'Космический курьер', 'Садовник', 'Рыбалка мечты', 'Мини-гольф'];
const ok = { enabled: true, reason: null }, C = 'c1', both = (x) => ({ title: x, description: x });
const iso = (ms) => new Date(ms).toISOString().slice(0, 10), NOW = Date.now(), day = (n) => iso(NOW - n * 864e5);
const MONTHS = Array.from({ length: 13 }, (_, i) => { const d = new Date(NOW); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - i); return iso(+d).slice(0, 7); });
const dmy = (a) => [String(a[2]).padStart(2, 0), String(a[1]).padStart(2, 0), a[0]].join('.');

const GAMES = NAMES.map((t, i) => ({ i, id: String(1001 + i), t, ru: i % 7 === 5 ? null : 30 + (i * 37) % 60, world: i % 5 === 4 ? null : 25 + (i * 23) % 65, fix: i === 4, draft: i % 4 === 1, pub: i !== 3 && i !== 4, inc: ((i * 7919) % 23) * 137, add: [2024 + i % 3, 1 + (i * 5) % 12, 1 + (i * 11) % 28], upd: [2025, 1 + (i * 7) % 12, 1 + (i * 13) % 28] }));
const SECTIONS = [['panel', 'Панель управления', 'game-panel.v1'], ['metrics', 'Метрики', 'game-metrics.v1'], ['promos', 'Акции', 'game-promos.v1'], ['abt', 'A/B-тесты креативов', 'ab-media.v1'], ['build-exp', 'A/B-тесты сборок', 'ab-build.v1'], ['published', 'Опубликованная версия', 'game-published.v1'], ['reviews', 'Отзывы игроков', 'game-reviews.v1']];

// графики: номер, вкладка, единица и линии (номер, название, роль, значение)
const M = 'metric', L = 'leader', wave = (n) => 1 + Math.sin(n / 3) / 8;
const shares = (own) => [['retention', 'Ваша игра', M, own], ['arcade', 'arcade', L, own * 1.4]];
const CHARTS = {
  players: ['game', 'Игроки', '', [['total', 'Всего', M, 900], ['new', 'Новые', M, 400]]],
  rating: ['game', 'Рейтинг', '', [['ru_cis', 'РФ и СНГ', M, 60], ['world', 'Мир', M, 48]]],
  play_time_for_player: ['game', 'Время в игре', 'мин', [['total', 'Всего', M, 11], ['new', 'Новые', M, 7], ['arcade', 'arcade', L, 14]]],
  play_time: ['game', 'Суммарное время', 'мин', [['total', 'Всего', M, 9900], ['new', 'Новые', M, 2800]]],
  ...Object.fromEntries([['ctr_icon_wo_my_games', 'Иконка'], ['ctr_cover', 'Обложка'], ['ctr_icon_my_games', 'Мои игры']].map(([id, t]) => [id, ['game', t, '%', [['ctr', 'CTR', M, 4], ['shows', 'Показы', M, 21000], ['arcade', 'arcade', L, 5]]]])),
  ...Object.fromEntries([['retention_d1', 14], ['retention_d3', 7], ['retention_d7', 4], ['retention_d14', 2.4], ['retention_w2', 5], ['retention_m2', 3]].map(([id, v]) => [id, ['game', 'Возврат ' + id.slice(10), '%', shares(v)]])),
  conversion_to_play: ['game', 'Конверсия', '%', [['share', 'Ваша игра', M, 82], ['arcade', 'arcade', L, 86]]],
  playtime_conversions: ['game', 'Длительность', '%', [['conv_1min', '1', M, 80], ['conv_3min', '3', M, 61], ['conv_5min', '5', M, 48], ['conv_10min', '10', M, 30], ['conv_30min', '30', M, 9]]],
  game_ready_api: ['performance', 'Game Ready', 'сек', [['gra_25', 'p25', M, 3], ['gra_50', 'p50', M, 5], ['gra_75', 'p75', M, 9], ['gra_95', 'p95', M, 21]]],
  time_to_interactive: ['performance', 'Time to interactive', 'сек', [['tti_25', 'p25', M, 1], ['tti_50', 'p50', M, 2], ['tti_75', 'p75', M, 4], ['tti_95', 'p95', M, 9]]],
  purchase_amount: ['adv', 'Доход', '₽', [['adv', 'Реклама', M, 310], ['inapp', 'Покупки', M, 90]]],
  paying_share: ['adv', 'Платящие', '%', [['share', 'Доля', M, 1.2], ['count', 'Число', M, 11], ['arcade', 'arcade', L, 1.6]]],
  average_inapp_revenue_per_paying_user: ['adv', 'ARPPU', '₽', [['avg_receipt', 'Чек', M, 120], ['arcade', 'arcade', L, 140]]],
  ...Object.fromEntries([['sticky', 6], ['interstitial', 2.5], ['rewarded', 1.1]].map(([id, v]) => [id, ['adv', id, '', [['per_player', 'На игрока', M, v], ['arcade', 'arcade', L, v * 1.2]]]]))
};
const chart = (id, from, to) => {
  const [, title, unit, lines] = CHARTS[id], days = [];
  if (from) for (let t = Date.parse(from); t <= Date.parse(to); t += 864e5) days.push(iso(t));
  return { id, title, description: title, availability: ok, emptyText: 'Нет данных', kind: 'line', stacking: null, xType: 'date', unit, export: null, series: !from ? [] : lines.map(([sid, label, role, v]) => ({ id: sid, label, role, unit, points: days.map((x) => { const n = Math.round((NOW - Date.parse(x)) / 864e5); return { x, y: n < 1 ? null : +(v * wave(n)).toFixed(2), partial: n < 1 }; }) })) };
};

export default function answer(path, q) {
  const g = GAMES.find((x) => x.id === (q.get('game') || path.match(/^games\/(\d+)/)?.[1]));
  const list = (o) => ({ version: '3', contextKey: C, ...o });
  const row = (x) => ({ id: x.id, title: x.t, iconUrl: null, origUrl: null, canOpen: true, ratings: [['ruCis', x.ru, 'РФ'], ['world', x.world, 'Мир']].map(([id, value, label]) => ({ id, label, value, tone: value === null ? 'normal' : 'success' })), statuses: x.fix ? [{ label: 'Нужны исправления', tone: 'danger', detail: null }] : [...(x.pub ? [{ label: 'Опубликовано', tone: 'success', detail: null }] : []), ...(x.draft || !x.pub ? [{ label: 'Черновик', tone: 'normal', detail: null }] : [])], actions: [{ id: 'metrics', title: 'Метрики', sectionId: 'metrics' }] });
  switch (path) {
    case 'session': return { version: '1', state: 'authenticated', epoch: 'e1', user: { name: 'Разработчик', email: null }, message: 'x', csrfToken: 'x', actions: [{ id: 'logout', title: 'Выйти', path: '/console/auth/logout' }] };
    case 'bootstrap': return list({ user: { name: 'Разработчик', email: null }, catalogScope: { kind: 'organization', organization: { id: '1', name: 'Студия' } }, directory: null, organizations: [{ id: '1', name: 'Студия' }], brand: 'yandex', locale: 'ru', sections: [['games', 'Игры', 'games.v1'], ['finance', 'Финансы', 'finance.v1'], ['organization', 'Организация', 'organization.v1']].map(([id, title, renderer]) => ({ id, renderer, title, availability: ok })), resources: [], impersonation: null });
    case 'games': {
      const f = q.get('filter') === 'default' ? 'published' : q.get('filter') || '', s = (q.get('q') || '').toLowerCase(), no = +q.get('pageNumber') || 0, size = +q.get('pageSize') || 10;
      const all = GAMES.filter((x) => (!s || x.t.toLowerCase().includes(s)) && (f === 'published' ? x.pub : f === 'draft' ? x.draft || (!x.pub && !x.fix) : f === 'off' ? !x.pub && !x.fix : true));
      return list({ rows: all.slice(no * size, no * size + size).map(row), pageNumber: no, pageSize: size, totalItems: all.length, defaultFilter: 'published', search: 'Поиск по названию', create: { id: 'create', title: 'Добавить игру', availability: ok }, documentation: null, filters: [['published', 'Опубликованы'], ['draft', 'С черновиком'], ['review', 'На проверке'], ['off', 'Сняты с публикации']].map(([id, title]) => ({ id, title })), content: { ...both('Игры'), labels: { game: 'Игра', rating: 'Рейтинг', ruCisRating: 'Рейтинг в РФ и СНГ', worldRating: 'Рейтинг в мире', status: 'Статус', publication: 'Публикация', nextVersion: 'Версия', actions: 'Действия', allGames: 'Все игры', count: 'Игр' }, empty: both('Нет игр'), noResults: both('Ничего не нашлось') }, emptyState: null });
    }
    case 'finance/income': {
      const p = q.get('period') || MONTHS[0], k = MONTHS.indexOf(p) + 1, page = +q.get('page') || 1, part = k === 1 ? .5 : 1 + k / 20;
      const all = GAMES.filter((x) => x.inc).map((x) => ({ id: x.id, title: x.t, iconUrl: null, origUrl: null, iap: null, advertising: x.inc * part, estimatedIncome: Math.round(x.inc * part) }));
      return list({ state: 'ready', emptyState: null, filters: { estimatedIncome: { period: { label: 'Период', options: MONTHS.map((value) => ({ value, title: value })) }, game: { label: 'Игра', options: [{ value: null, title: 'Все' }] } } }, income: { emptyState: null, period: p, game: null, currency: 'RUB', totalEstimatedIncome: { value: all.reduce((a, r) => a + r.estimatedIncome, 0), ...both('Расчётный доход') }, labels: { game: 'Игра', iap: 'Покупки', advertising: 'Реклама', estimatedIncome: 'Доход' }, rows: all.slice((page - 1) * 10, page * 10), pagination: { page, pageSize: 10, totalItems: all.length } } });
    }
    default:
  }
  if (!g) return null;
  const range = { start: q.get('dateFrom') || day(30), end: q.get('dateTo') || day(1), min: day(360), max: day(1), label: 'Период' }, tab = q.get('tab') || 'game';
  const mine = { contextKey: C, gameId: g.id }, field = (id, label, value) => ({ id, label, value, documentation: null, items: [] });
  const own = Object.keys(CHARTS).filter((id) => CHARTS[id][0] === tab), shut = { answerHint: 'Ответ увидят все', allReviews: 'Все отзывы', openReview: 'Открыть отзыв', rating: 'Оценка', ratingCount: 'Оценок', reviewCount: 'Отзывов', sort: 'Сортировка', more: 'Ещё', noText: 'Без текста', noRating: 'Без оценки', officialAnswer: 'Ответ разработчика', likes: 'Нравится', dislikes: 'Не нравится', cancel: 'Отмена', deleteDialogTitle: 'Удалить ответ?', deleteConfirm: 'Удалить', unknown: 'Неизвестно', checkStatus: 'Проверить', saved: 'Сохранено', deleted: 'Удалено', conflict: 'Ответ изменился', invalid: 'Не подходит' };
  switch (path.replace(/^games\/\d+\//, '')) {
    case 'game-context': return list({ game: { id: g.id, title: g.t, iconUrl: null, origUrl: null }, sections: SECTIONS.map(([id, title, renderer]) => ({ id, renderer, title, availability: ok })), defaultSectionId: 'panel', backTitle: 'Игры' });
    case 'game-panel/alerts': return { ...mine, alerts: [] };
    case 'game-panel': {
      const w = (o) => ({ title: 'Плитка', description: 'Пояснение к плитке', availability: ok, emptyText: 'Нет данных', state: 'available', retryable: false, navigation: null, ...o }), week = { start: day(7), end: day(1), sampleCount: 7, aggregation: 'mean' };
      return { version: '3', ...mine, title: 'Панель управления', catalogAction: null, widgets: [
        w({ kind: 'rating', id: 'rating', title: 'Рейтинг', ratings: [{ id: 'ruCis', label: 'РФ и СНГ', value: 67, tone: 'success' }, { id: 'world', label: 'Мир', value: 48, tone: 'normal' }] }),
        ...[['players', 'Игроки', 900, ''], ['playTimePerPlayer', 'Время в игре', 11, 'мин'], ['gameReady', 'Загрузка', 5, 'сек']].map(([id, title, value, unit]) => w({ kind: 'scalar', id, title, value, unit: unit || null, metadata: week })),
        ...[['countries', 'Страны', ['Россия', 'Беларусь', 'Казахстан']], ['platforms', 'Устройства', ['Android', 'Windows', 'iOS']]].map(([id, title, names]) => w({ kind: 'distribution', id, title, items: names.map((label, i) => ({ id: label, label, value: 600 >> i, metadata: { ...week, aggregation: 'mean_daily_players' } })) }))] };
    }
    case 'game-metrics': return { version: '1', ...mine, title: 'Метрики', documentation: { label: 'Справка', url: 'https://yandex.ru/dev/games/doc/ru/console/metrics' }, settingsLabel: 'Настройки', tabs: [['game', 'Игра'], ['adv', 'Монетизация'], ['performance', 'Производительность']].map(([id, label]) => ({ id, label })), activeTab: tab, filters: [], dateRange: range, toggles: [], events: [], groups: [{ id: 'g1', title: 'Показатели', summaries: [], charts: own.slice(0, 6).map((id) => chart(id)), tables: [] }], deferred: { chartIds: own.slice(0, 6), maxChartIds: 6, details: true } };
    case 'game-metrics/details': return { ...mine, activeTab: tab, dateRange: range, groups: [{ id: 'g1', summaries: [], tables: [] }], filters: [], events: [] };
    case 'game-metrics/charts': return { ...mine, activeTab: tab, dateRange: range, charts: (q.get('chartIds') || own.join()).split(',').filter((id) => CHARTS[id]).map((id) => chart(id, range.start, range.end)) };
    case 'game-reviews': return { version: '3', ...mine, title: 'Отзывы игроков', description: 'Что пишут об игре', labels: shut, emptyTitle: 'Пока пусто', emptyDescription: 'Отзывов нет', rating: { value: 4.2, maximum: 5 }, ratingCount: 50, ratingDistribution: [5, 4, 3, 2, 1].map((rating) => ({ rating, count: 10, share: 20 })), summaryText: null, reviewCount: 20 + g.i, sort: 'by_time', sortOptions: [{ id: 'by_time', title: 'Сначала новые' }], offset: 0, nextOffset: null, listControls: null, reviewId: null, reviews: Array.from({ length: 5 }, (_, i) => ({ id: 'r' + i, authorName: 'Игрок ' + (i + 1), time: NOW - i * 864e5, text: 'Хорошая игра, спасибо за новые уровни и быструю загрузку', rating: { value: 5 - i, maximum: 5 }, likes: i, dislikes: 0, answer: null, answerAction: { id: 'answer', title: 'Ответить', availability: ok }, deleteAction: null })), answerAvailability: ok, complaintAvailability: ok, complaintLink: null, documentation: null };
    case 'published': return g.pub ? { ...mine, title: 'Опубликованная версия', updateLabel: null, mediaLabels: null, summary: [field('firstPublication', 'Первая публикация', dmy(g.add)), field('lastChange', 'Последнее изменение', dmy(g.upd))], sections: [{ id: 'main', title: 'Общее', fields: [field('category', 'Категория', 'Головоломки'), field('age', 'Возраст', '6+')] }], build: null, localizationsTitle: 'Языки', languageLabel: 'Язык', textsTitle: 'Тексты', mediaTitle: 'Картинки', localizations: [], documentation: null } : null;
    case 'ab-media': return list({ gameId: g.id, revision: 'r1', ...both('A/B-тесты креативов'), overviewTitle: 'Обзор', documentation: { title: 'x', url: 'x' }, learnMore: { title: 'x', url: 'x' }, tips: [], audiences: [], notice: null, legacyUrl: null, labels: { history: 'История', icon: 'Иконка', cover: 'Обложка', dates: 'Даты', status: 'Статус', details: 'Подробнее', noHistory: 'Нет' }, current: [], form: null, experiments: [], selected: null, metrics: [], metricsNotice: null, nextPage: null, commandIds: [] });
    case 'ab-build': return list({ gameId: g.id, revision: 'r1', ...both('A/B-тесты сборок'), overviewTitle: 'Обзор', documentation: { title: 'x', url: 'x' }, tips: [], labels: { experiment: 'Эксперимент', dates: 'Даты', status: 'Статус', history: 'История', empty: 'Нет', back: 'Назад' }, start: { id: 'x', title: 'Начать', availability: ok }, activeId: null, experiments: [], selected: null, form: null, notice: null, upload: ok, uploadLimit: 1, uploadHint: 'x', page: 1, total: 0, learnMore: { title: 'x', url: 'x' }, refreshAfterSeconds: null, reportNotice: null });
    case 'game-promos': return { version: '1', ...mine, ...both('Акции'), documentation: null, create: { id: 'create', title: 'Создать', availability: ok }, labels: { promotion: 'Акция', period: 'Период', status: 'Статус', empty: 'Нет' }, rows: g.i === 1 ? [{ id: '9', title: 'Зимние скидки', type: null, imageUrl: null, origUrl: null, startTime: (NOW / 1000 | 0) - 1e5, endTime: (NOW / 1000 | 0) + 4e5, status: 'active', statusLabel: 'Идёт' }] : [], pagination: { page: +q.get('page') || 1, pageSize: +q.get('pageSize') || 10, totalItems: g.i === 1 ? 1 : 0 }, emptyState: null };
    default: return null;
  }
}
