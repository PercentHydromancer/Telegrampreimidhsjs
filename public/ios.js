const $ = (s) => document.querySelector(s),
  screenEl = $('section'),
  main = $('main'),
  sheet = $('dialog')
const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const icon = (k) => '<i class="icon-' + k + '"></i>'
const mask = (k) => '<i class="mask" style="--img:url(ios/' + k + '.png)"></i>'
const btn = (a, t, c = '', title = '') =>
  '<button class="' +
  c +
  '" data-act="' +
  esc(a) +
  '" aria-label="' +
  esc(title || t.replace(/<[^>]+>/g, '')) +
  '">' +
  t +
  '</button>'
const photo = (n) => 'ios/' + n + '.jpg'
const lake = photo('1470770841072-f978cf4d019e'),
  music = photo('1492684223066-81342ee5ff30'),
  road = photo('1500530855697-b586d89ba3ee'),
  city = photo('1519608487953-e999c86e7455'),
  sky = photo('1519681393784-d120267933ba')
const chats = [
  [0, 'Избранное', '', 'IMG_420.png', 'Пт', 'Все', 0, lake],
  [
    2,
    'Алина Волкова',
    photo('women44'),
    'Тогда до вечера! 🤍',
    '9:41',
    'Личные',
    0,
    road,
  ],
  [3, 'Максим', photo('men32'), 'Как насчёт кофе?', '9:41', 'Личные', 1, city],
  [4, 'Sound Wave', music, 'В эфире новый сет 🎧', '9:41', 'Каналы', 1, music],
  [
    5,
    'Путешествия',
    lake,
    'Вот куда едем этим летом!',
    '9:22',
    'Группы',
    0,
    lake,
  ],
  [
    6,
    'София',
    photo('women68'),
    'Спасибо за подарок 💙',
    '9:12',
    'Личные',
    1,
    sky,
  ],
  [
    7,
    'Данил Ковалёв',
    photo('men75'),
    'Смотри, что нашёл',
    '8:28',
    'Личные',
    1,
    road,
  ],
  [8, 'Дизайн', city, 'Макеты готовы', '8:16', 'Группы', 2, city],
  [9, 'Анна', photo('women32'), 'Отличная идея!', 'Вчера', 'Личные', 0, music],
  [10, 'Ночное небо', sky, 'Северное сияние', 'Вчера', 'Каналы', 2, sky],
  [1, 'Заметки', '', '', '', 'Личные', 0],
].map(([id, name, pic, text, time, folder, count, image]) => ({
  id,
  name,
  pic,
  text,
  time,
  folder,
  count,
  image,
}))
const byId = (id) => chats.find((c) => c.id === +id)
let me,
  tab = 2,
  folder = 'Все',
  peer = null,
  edit = false,
  catalog = [],
  stickers = [],
  timer,
  rec,
  storyPhoto,
  oldest
const key = 'giftgram.ui.v2',
  state = JSON.parse(
    localStorage.getItem(key) ||
      '{"read":[],"pins":[0,2],"archive":[],"seen":[]}',
  )
function notice(t) {
  let n = $('#toast')
  n.textContent = t
  n.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => (n.hidden = true), 2600)
}
function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(state))
  } catch {
    notice('Не удалось сохранить настройки')
  }
}
function avatar(c, ring = false, extra = '') {
  return (
    '<span class="avatar ' +
    (ring && !state.seen.includes(c.id) ? 'ring ' : '') +
    (c.id === 4 ? 'pink' : '') +
    '">' +
    (c.id === 0
      ? mask('Saved')
      : c.pic || c.photo
        ? '<img alt="" src="' + esc(c.pic || c.photo) + '">'
        : esc(c.name[0])) +
    extra +
    '</span>'
  )
}
const unread = (c) => (state.hide || state.read.includes(c.id) ? 0 : c.count)
const visible = () => chats.filter((c) => c.id < 2 || !state.hide || c.last)
const pinned = (c) => state.pins.includes(c.id)
const timeOf = (t) =>
  new Date(t).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })
function row(c, compact = false) {
  const m = c.last,
    pin = pinned(c),
    muted = [4, 5, 10].includes(c.id),
    count = unread(c)
  const lastGift = giftBy(m?.gift)
  const look = lastGift && resolveLook(m.gift, m.look)
  const preview = m
    ? m.body ||
      m.filename ||
      (look ? lastGift.name + ' · ' + look.model.name : lastGift?.name) ||
      (m.gift.startsWith('asset:') ? 'Стикер' : '🎁 Подарок')
    : state.hide
      ? ''
      : c.text
  return btn(
    (edit && !compact ? 'options:' : 'chat:') + c.id,
    avatar(
      c,
      !state.hide && !compact && c.id >= 2 && c.id <= 5,
      c.id === 2 ? '<span class="online"></span>' : '',
    ) +
      '<span class="info"><span class="copy"><b>' +
      esc(c.name) +
      (c.id === 2
        ? ' <span class="blue">★</span>'
        : c.id === 6
          ? ' 🪐'
          : muted
            ? ' ' + mask('PeerMutedIcon').replace('mask', 'mask mute')
            : '') +
      '</b>' +
      (!m && !compact && c.folder === 'Группы'
        ? '<span class="sender">' + (c.id === 5 ? 'Алина' : 'Данил') + '</span>'
        : '') +
      '<span class="preview">' +
      (compact
        ? c.folder === 'Личные'
          ? 'Демоконтакт'
          : c.folder
        : (lastGift
            ? '<img src="' +
              (look
                ? modelImage(look.model)
                : 'webp/' + lastGift.id + '.webp') +
              '"> '
            : !m && !c.id && !state.hide
              ? '<img src="' + lake + '"> '
              : '') + esc(preview)) +
      '</span></span>' +
      (compact
        ? ''
        : '<time>' +
          ((m || c.id === 2) && c.id ? icon('message-read') + ' ' : '') +
          esc(m ? timeOf(m.created) : state.hide ? '' : c.time) +
          (count
            ? '<em class="' + (muted ? 'dim' : '') + '">' + count + '</em>'
            : pin
              ? '<span class="pin">' + icon('pin-filled') + '</span>'
              : '') +
          '</time>') +
      '</span>',
    pin && !compact ? 'row pinned' : 'row',
    c.name,
  )
}
function headerBar(title, left = '', right = '') {
  return (
    '<header>' + left + '<strong>' + title + '</strong>' + right + '</header>'
  )
}
const menuIcons = {
  profile: 'Profile',
  'chat:0': 'SavedMessages',
  market: 'Gift',
  account: 'Stars',
  privacy: 'Privacy',
  appearance: 'Appearance',
  theme: 'Wallpaper',
  stickers: 'Sticker',
  folders: 'Folder',
}
function line(action, label, ic, color = '#0088ff', tail = '') {
  const symbol = menuIcons[action]
  const artwork = symbol
    ? '<i style="background:' + color + '">' + mask('native/' + symbol) + '</i>'
    : icon(ic).replace('<i ', '<i style="background:' + color + '" ')
  return btn(action, artwork + '<span>' + label + '</span>' + tail, 'line')
}
const group = (t) => '<div class="group">' + t + '</div>'
const note = (t) => '<div class="note">' + t + '</div>'
const motion = (path) =>
  '<span class="sticker" data-path="' + esc(path) + '.tgs"></span>'
const empty = (title, path = 'ChatListNoResults') =>
  '<div class="empty">' + motion('ios/' + path) + title + '</div>'
function render(reset = false) {
  dismissTools()
  let scroll = reset ? 0 : screenEl.scrollTop
  let list = visible().filter((c) => !state.archive.includes(c.id))
  const count = list.reduce((s, c) => s + unread(c), 0)
  $('footer').innerHTML =
    '<nav>' +
    ['Контакты', 'Звонки', 'Чаты', 'Настройки']
      .map((title, i) =>
        btn(
          'tab:' + i,
          mask('Icon' + ['Contacts', 'Calls', 'Chats', 'Settings'][i]) +
            title +
            (i === 2 && count ? '<em>' + count + '</em>' : ''),
          tab === i ? 'active' : '',
          title,
        ),
      )
      .join('') +
    '</nav>' +
    btn('search', mask('SearchIcon'), 'glass', 'Поиск')
  screenEl.className = tab === 3 ? 'grouped' : ''
  let html = ''
  if (tab === 2) {
    html = headerBar(
      'Чаты <span class="star">★</span>',
      btn('edit', edit ? 'Готово' : 'Править', 'glass'),
      '<div class="glass actions">' +
        btn('uploadStory', icon('add-story'), '', 'Добавить историю') +
        btn('contacts', mask('ComposeIcon'), '', 'Новое сообщение') +
        '</div>',
    )
    if (!state.hide || storyPhoto)
      html +=
        '<div class="strip">' +
        btn(
          storyPhoto ? 'story:1' : 'uploadStory',
          avatar(
            { ...me, photo: storyPhoto || me.photo || photo('women32') },
            false,
            '<span class="plus">+</span>',
          ) + 'Моя история',
        ) +
        (state.hide
          ? ''
          : [2, 4, 3, 6, 7, 5, 9]
              .map((id) => {
                let c = byId(id)
                return btn(
                  'story:' + id,
                  avatar(c, true) + c.name.split(' ')[0],
                )
              })
              .join('')) +
        '</div>'
    let folders = ['Все', 'Личные', 'Группы', 'Каналы']
    if (state.archive.length) folders.push('Архив')
    if (!folders.includes(folder)) folder = 'Все'
    if (!state.hide || state.archive.length)
      html +=
        '<div class="folders">' +
        folders
          .map((f) => {
            let n = list.filter(
              (c) => c.folder === f && c.id > 1 && unread(c),
            ).length
            return btn(
              'folder:' + f,
              f +
                (n
                  ? ' <em class="' +
                    (f === 'Каналы' ? 'dim' : '') +
                    '">' +
                    n +
                    '</em>'
                  : ''),
              f === folder ? 'active' : '',
            )
          })
          .join('') +
        '</div>'
    list =
      folder === 'Архив'
        ? visible().filter((c) => state.archive.includes(c.id))
        : list.filter((c) => folder === 'Все' || c.folder === folder)
    list.sort(
      (a, b) =>
        Number(pinned(b)) - Number(pinned(a)) ||
        (b.last?.created || 0) - (a.last?.created || 0),
    )
    html += list.map((c) => row(c)).join('') || empty('Нет чатов')
    html += note(
      'Giftgram · На этом устройстве' + (!state.hide ? ' · Демо' : ''),
    )
  } else if (tab === 3) {
    html = settings()
  } else if (tab === 0)
    html =
      headerBar(
        'Контакты',
        '<span></span>',
        btn('search', mask('SearchIcon'), 'glass circle', 'Поиск'),
      ) + (contacts() || empty('Нет контактов'))
  else
    html =
      headerBar('Звонки') +
      empty('Нет звонков', 'CallsPlaceholder') +
      note(
        'Для звонков между пользователями нужен сервер. На GitHub Pages доступна запись голосовых сообщений в чате.',
      )
  screenEl.innerHTML = html
  screenEl.scrollTop = scroll
  animate(screenEl)
}
function contacts() {
  return visible()
    .filter((c) => c.id > 1 && c.folder === 'Личные')
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => row(c, true))
    .join('')
}
function modal(title, html) {
  sheet.innerHTML =
    headerBar(
      esc(title),
      '<span></span>',
      btn('close', icon('close'), 'glass circle', 'Закрыть'),
    ) + html
  if (!sheet.open) sheet.showModal()
  sheet.scrollTop = 0
  animate(sheet)
}
const players = new Map()
const observer = new IntersectionObserver((entries) =>
  entries.forEach(async ({ target: el, isIntersecting }) => {
    if (!isIntersecting) {
      players.get(el)?.destroy()
      players.delete(el)
      if (el.dataset.still) el.style.backgroundImage = el.dataset.still
      return
    }
    try {
      if (!el.isConnected || players.has(el)) return
      const r = await fetch(el.dataset.path)
      if (!r.ok) throw Error(r.status)
      const bytes = new Uint8Array(await r.arrayBuffer())
      const animationData =
        bytes[0] === 31 && bytes[1] === 139
          ? await new Response(
              new Blob([bytes])
                .stream()
                .pipeThrough(new DecompressionStream('gzip')),
            ).json()
          : JSON.parse(new TextDecoder().decode(bytes))
      if (!el.isConnected || players.has(el)) return
      el.textContent = ''
      const player = lottie.loadAnimation({
        container: el,
        renderer: 'canvas',
        loop: false,
        autoplay:
          !state.still &&
          !matchMedia('(prefers-reduced-motion: reduce)').matches,
        animationData,
      })
      if (el.style.backgroundImage) {
        el.dataset.still = el.style.backgroundImage
        el.style.backgroundImage = 'none'
      }
      players.set(el, player)
    } catch {
      if (el.isConnected && !el.style.backgroundImage) el.textContent = '◇'
    }
  }),
)
function animate(root) {
  for (const [el, p] of players)
    if (!el.isConnected) {
      p.destroy()
      players.delete(el)
      observer.unobserve(el)
    }
  root.querySelectorAll('[data-path]').forEach((el) => observer.observe(el))
}
sheet.onclose = () => {
  if (sheet.open) return
  sheet.innerHTML = ''
  animate(sheet)
}
const stars = (n) => '⭐ ' + n.toLocaleString('ru-RU')
let balance = 0,
  spending = false
const first = [
  'Мишка',
  'Сердце',
  'Роза',
  'Подарочная коробка',
  'Букет',
  'Торт',
  'Ракета',
  'Шампанское',
  'Кубок',
  'Кольцо',
  'Бриллиант',
]
function account() {
  modal(
    'Мои звёзды',
    '<div class="profile">' +
      motion('telegram/tgs/stars/StarReaction') +
      '<h2>' +
      stars(balance) +
      '</h2>Звёзды Giftgram</div>' +
      note(
        'Виртуальные звёзды выдаёт владелец проекта. Для начисления передайте ему код этого браузера.',
      ) +
      group(
        '<input readonly class="code" aria-label="Код браузера" value="' +
          localChat.code +
          '">',
      ) +
      btn('copyCode', 'Скопировать код', 'primary') +
      btn('restore', 'Вернуться в магазин', 'returnShop'),
  )
}
const tones = [
  '#cd97ef,#7753ba',
  '#86b7eb,#44529c',
  '#fca1b9,#bd487a',
  '#ffca87,#e17d54',
  '#89d1b3,#318d81',
  '#79d3ef,#3374bc',
]
const tone = (n) =>
  '--tone:radial-gradient(ellipse at 50% 32%,' + tones[n % tones.length] + ')'
const giftBy = (id) => catalog.find((g) => g.id === id)
const ranked = () =>
  [...catalog].sort(
    (a, b) =>
      a.stars - b.stars || first.indexOf(a.name) - first.indexOf(b.name),
  )
state.favorites ??= []
state.reactions ??= {}
let filter = 'Все',
  query = '',
  marketY = 0,
  recipient = null,
  focusMessage,
  quote = ''
function tile(g) {
  const pos = catalog.indexOf(g)
  return btn(
    'gift:' + g.id,
    '<span class="art" style="' +
      tone(pos) +
      '"><img loading="lazy" alt="' +
      esc(g.name) +
      '" src="webp/' +
      g.id +
      '.webp"><span>' +
      stars(g.stars) +
      '</span>' +
      (state.favorites.includes(g.id) ? '<b>♥</b>' : '') +
      '</span>',
    g.regular || g.unupgraded ? 'tile regular' : 'tile',
    g.name + ' · ' + stars(g.stars),
  )
}
function gallery() {
  const options = [
    'Все',
    'Обычные',
    'Без улучшения',
    'Коллекционные',
    'Избранные',
    '⭐ 15',
    '⭐ 25',
    '⭐ 50',
    '⭐ 100',
    'А — Я',
  ]
  $('#filters').innerHTML = options
    .map((x) => btn('filter:' + x, x, x === filter ? 'selected' : ''))
    .join('')
  let gifts = ranked()
  if (filter === 'Обычные') gifts = gifts.filter((g) => g.regular)
  if (filter === 'Без улучшения')
    gifts = gifts.filter((g) => g.unupgraded || g.regular)
  if (filter === 'Коллекционные')
    gifts = gifts.filter((g) => modelsFor(g.id).length)
  if (filter.startsWith('⭐'))
    gifts = gifts.filter((g) => stars(g.stars) === filter)
  if (filter === 'Избранные')
    gifts = gifts.filter((g) => state.favorites.includes(g.id))
  if (filter === 'А — Я') gifts.sort((a, b) => a.name.localeCompare(b.name))
  gifts = gifts.filter((g) =>
    (
      g.name +
      ' ' +
      (g.alias || '') +
      ' ' +
      g.stars +
      (g.name.toLowerCase().includes('мишка')
        ? ' мишки медведь teddy bear'
        : '') +
      (g.name === 'Роза' ? ' розы rose' : '')
    )
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  $('#results').innerHTML = gifts.length
    ? '<div class="grid shop">' + gifts.map(tile).join('') + '</div>'
    : empty(
        filter === 'Избранные' && !query
          ? 'Нажмите сердечко в карточке подарка'
          : 'Нет совпадений',
      )
  animate(sheet)
}
function market(restore = false) {
  if (!restore) {
    query = ''
    filter = 'Все'
    marketY = 0
  }
  modal(
    'Магазин подарков',
    '<div class="store"><div class="store-tools"><label>' +
      icon('search') +
      '<input placeholder="Поиск подарков" value="' +
      esc(query) +
      '"></label><div id="filters"></div></div><div id="results"></div></div>',
  )
  $('dialog header strong').textContent = 'Подарки'
  $('dialog header span').outerHTML = btn(
    'account',
    stars(balance),
    'balance',
    'Мои звёзды',
  )
  gallery()
  $('.store input').oninput = (e) => {
    query = e.target.value
    gallery()
    sheet.scrollTop = 0
  }
  sheet.scrollTop = marketY
}
function picker(isGift) {
  recipient = peer !== null && tab === 2 ? peer : null
  currentLook = ''
  if (isGift) return market()
  showStickers()
}
function favoriteButton(id) {
  const on = state.favorites.includes(id)
  return btn(
    'favorite:' + id,
    icon(on ? 'heart' : 'heart-outline'),
    'glass circle love',
    on ? 'Убрать из избранных' : 'В избранные',
  )
}
function giftDetail(id) {
  if (!sheet.open) {
    query = ''
    filter = 'Все'
    marketY = 0
  }
  const g = giftBy(id)
  if (!g) return
  if ($('.store')) marketY = sheet.scrollTop
  const look = resolveLook(id, currentLook)
  modal(
    '',
    `<div class="showcase ${!look && (g.regular || g.unupgraded) ? 'standard' : ''}" style="${lookStyle(look, g)}">
 ${btn('restore', '‹', 'glass circle back', 'К подаркам')}${favoriteButton(id)}
 ${giftArt(g, look)}<h2>${esc(look ? g.alias || g.name : g.name)}</h2><p>${look ? esc(look.model.name) : (g.regular ? 'Обычный' : g.unupgraded ? 'Неулучшенный' : 'Коллекционный') + ' подарок'}</p></div>` +
      designLine(g, look) +
      group(
        '<div class="fact"><small>Получатель</small>' +
          btn(
            'select:' + id,
            recipient === null ? 'Выбрать ›' : esc(byId(recipient).name) + ' ›',
            'blue',
          ) +
          '</div><div class="fact"><small>Цена</small>' +
          stars(g.stars) +
          '</div><div class="fact"><small>Баланс Giftgram</small>' +
          btn('account', stars(balance) + ' ›', 'blue') +
          '</div>',
      ) +
      (recipient === null
        ? btn('select:' + id, 'Выбрать получателя', 'primary')
        : balance >= g.stars
          ? btn('buy:' + id, 'Подарить за ' + stars(g.stars), 'primary')
          : btn(
              'account',
              'Не хватает ' + stars(g.stars - balance),
              'primary',
            )) +
      btn('choose:' + id, 'Отправить в демочат бесплатно', 'returnShop') +
      note('Демоподарки не списывают звёзды и не имеют денежной ценности.'),
  )
}
function hero(c, own) {
  const quick = (a, ic, t) => btn(a, icon(ic) + '<span>' + t + '</span>')
  return (
    '<div class="hero" style="' +
    tone(state.color ?? 1) +
    '">' +
    (own
      ? headerBar(
          'Настройки',
          btn('color', icon('palette'), 'glass circle', 'Цвет профиля'),
          btn('profile', 'Изм.', 'glass'),
        )
      : '') +
    '<div class="profile">' +
    (own ? btn('profile', avatar(c), '', 'Фото профиля') : avatar(c)) +
    '<h2>' +
    esc(c.name) +
    '</h2><div>' +
    (own ? '@' + esc(c.login) : c.id > 1 ? 'Демочат' : 'На этом устройстве') +
    '</div></div>' +
    '<div class="quick">' +
    (own
      ? quick('chat:0', 'saved-messages-filled', 'Избранное') +
        quick('profile', 'edit', 'Изменить')
      : quick('close', 'message', 'Чат') +
        quick('findText', 'search', 'Поиск')) +
    quick('market', 'gift-filled', 'Подарить') +
    '</div></div>'
  )
}
function shelf() {
  const list = state.favorites.map(giftBy).filter(Boolean)
  return (
    '<div class="group shelf">' +
    btn(
      'market',
      '<b>' +
        (list.length ? 'Избранные подарки' : 'Магазин подарков') +
        '</b><span>Все ›</span>',
      'shelf-title',
    ) +
    '<div class="shop grid">' +
    (list.length ? list : ranked()).slice(0, 3).map(tile).join('') +
    '</div></div>'
  )
}
function details() {
  const c = byId(peer)
  const gifts = Array.from($('#log').querySelectorAll('[data-gift]'), (el) =>
    giftBy(el.dataset.gift),
  ).filter(Boolean)
  modal(
    '',
    hero(c, false) +
      group(
        line('attachInfo', 'Файлы и медиа', 'attach', '#4c95fa') +
          line('market', 'Отправить подарок', 'gift-filled', '#ec5289'),
      ) +
      (gifts.length
        ? '<div class="grid shop">' + gifts.map(tile).join('') + '</div>'
        : ''),
  )
}
function findInChat(files) {
  const entries = [...$('#log').querySelectorAll('.bubble,.parcel')]
  modal(
    files ? 'Файлы и медиа' : 'Поиск в чате',
    (files ? '' : '<input class="search" placeholder="Сообщение">') +
      '<div id="matches"></div>',
  )
  function show(q) {
    $('#matches').innerHTML =
      entries
        .map((el, i) => {
          const media = el.querySelector('img,video,audio,a')
          if (
            (files && !media) ||
            !el.innerText.toLowerCase().includes(q.toLowerCase())
          )
            return ''
          return btn(
            'jump:' + i,
            (media?.tagName === 'IMG'
              ? '<img class="thumb" src="' + esc(media.src) + '">'
              : '') +
              '<span>' +
              esc(el.innerText.slice(0, 100)) +
              '</span>',
            'line',
          )
        })
        .join('') || note('Нет совпадений')
  }
  show('')
  if (!files) {
    $('.search').oninput = (e) => show(e.target.value)
    $('.search').focus()
  }
}
function choose(id) {
  if (recipient !== null) return action('to:' + recipient + ':' + id)
  modal(
    'Отправить в чат',
    visible()
      .map((c) => btn('to:' + c.id + ':' + id, avatar(c) + esc(c.name), 'line'))
      .join(''),
  )
}
let urls = []
function bubble(m) {
  let body = esc(m.body)
  if (m.image) body = '<img class="media" src="' + m.image + '">' + body
  if (m.gift) {
    if (m.gift.startsWith('asset:'))
      body = motion('telegram/tgs/' + m.gift.slice(6))
    else if (giftBy(m.gift)) {
      const g = giftBy(m.gift),
        look = resolveLook(m.gift, m.look)
      return (
        '<div class="parcel ' +
        (!look && (g.regular || g.unupgraded) ? 'standard' : '') +
        '" data-gift="' +
        g.id +
        '" style="' +
        lookStyle(look, g) +
        '">' +
        giftArt(g, look) +
        '<h3>' +
        esc(look ? g.alias || g.name : g.name) +
        '</h3>' +
        (look
          ? '<div class="variantName">' + esc(look.model.name) + '</div>'
          : '') +
        '<span>' +
        (m.cost ? stars(m.cost) : 'Демоподарок') +
        ' · ' +
        timeOf(m.created) +
        '</span>' +
        btn(
          'gift:' + g.id + (look ? ':' + encodeLook(look) : ''),
          'Посмотреть',
        ) +
        '</div>'
      )
    }
  }
  if (m.file) {
    let url = URL.createObjectURL(m.file)
    urls.push(url)
    body =
      (m.mime.startsWith('audio/')
        ? '<audio controls src="' + url + '"></audio>'
        : m.mime.startsWith('video/')
          ? '<video controls src="' + url + '"></video>'
          : (m.mime.startsWith('image/')
              ? '<img class="media" src="' + url + '">'
              : '') +
            '<a href="' +
            url +
            '" download="' +
            esc(m.filename) +
            '">' +
            esc(m.filename) +
            '</a>') + body
  }
  return (
    '<div data-key="' +
    esc(peer + '-' + (m.id || m.time + '-' + !!m.sender)) +
    '" class="bubble ' +
    (m.sender ? 'out' : '') +
    '">' +
    (m.quote ? '<blockquote>' + esc(m.quote) + '</blockquote>' : '') +
    '<span class="messageBody">' +
    body +
    '</span>' +
    reactionMarkup(peer + '-' + (m.id || m.time + '-' + !!m.sender)) +
    '<time>' +
    (m.time || timeOf(m.created)) +
    '</time></div>'
  )
}
function sample(c) {
  if (state.hide || c.id === 1) return ''
  let messages =
    c.id === 2
      ? [
          {
            body: 'Привет! Выбрала маршрут на выходные? 😊',
            sender: 1,
            time: '9:30',
          },
          { image: lake, body: 'Да! Смотри, какое озеро 😍', time: '9:33' },
          {
            body: 'Красота! Давай вечером всё обсудим?',
            sender: 1,
            time: '9:35',
          },
          { body: 'Давай, как обычно в семь?', time: '9:37' },
          { body: 'Да, буду ждать ☕️', sender: 1, time: '9:40' },
        ]
      : []
  messages.push({
    body: c.text,
    image: c.id !== 2 ? c.image : null,
    time: c.time,
  })
  return '<span class="date">Сегодня</span>' + messages.map(bubble).join('')
}
function stopRecording(discard = true) {
  if (!rec) return
  if (discard) rec.onstop = null
  rec.stop()
  rec.stream.getTracks().forEach((t) => t.stop())
  rec = null
}
function leave() {
  quote = ''
  stopRecording()
  peer = null
  main.hidden = true
  main.innerHTML = ''
  urls.forEach((u) => URL.revokeObjectURL(u))
  urls = []
  animate(main)
}
async function openChat(id) {
  sheet.close()
  leave()
  peer = +id
  let c = byId(id)
  edit = false
  tab = 2
  if (!state.read.includes(peer)) {
    state.read.push(peer)
    persist()
  }
  render()
  let rows = await localChat.api('chat/' + id)
  if (peer !== +id) return
  applyPaper()
  main.innerHTML =
    headerBar(
      '',
      btn('back', '‹', 'glass circle back', 'Назад'),
      btn(
        'details',
        '<b>' +
          esc(c.name) +
          '</b><small>' +
          (id > 1 ? 'демочат' : 'на этом устройстве') +
          '</small>',
        'glass peer',
      ) + btn('details', avatar(c), '', 'Сведения'),
    ) +
    '<div id="log">' +
    (rows.length === 50 ? btn('older', 'Показать ещё', 'date') : sample(c)) +
    rows.map(bubble).join('') +
    '</div><div class="composer">' +
    btn(
      'attach',
      mask('native/IconAttachment'),
      'glass circle',
      'Прикрепить файл',
    ) +
    '<form class="glass"><input placeholder="Сообщение" autocomplete="off">' +
    btn('market', mask('native/AccessoryIconGift'), '', 'Подарок') +
    btn('stickers', mask('native/AccessoryIconStickers'), '', 'Стикеры') +
    '</form>' +
    btn(
      'mic',
      mask('native/IconMicrophone'),
      'glass circle',
      'Голосовое сообщение',
    ) +
    '</div>'
  oldest = rows[0]?.id
  main.hidden = false
  const log = $('#log')
  log.scrollTop = log.scrollHeight
  log
    .querySelectorAll('img')
    .forEach((im) => (im.onload = () => (log.scrollTop = log.scrollHeight)))
  animate(log)
  $('form').onsubmit = (e) => {
    e.preventDefault()
    send({ body: $('form input').value.trim() })
  }
  $('form input').oninput = updateMic
}
function updateMic() {
  const b = $('.composer>button:last-child')
  const typing = !!$('form input').value.trim() && !rec
  b.dataset.act = typing ? 'send' : 'mic'
  b.setAttribute(
    'aria-label',
    typing ? 'Отправить' : rec ? 'Остановить запись' : 'Голосовое сообщение',
  )
  b.innerHTML = rec
    ? '🔴'
    : mask(typing ? 'native/SendIcon' : 'native/IconMicrophone')
  b.classList.toggle('blue', typing)
}
async function send(data) {
  if (!data.body && !data.file && !data.gift) return
  sheet.close()
  if (data.gift && resolveLook(data.gift, currentLook)) data.look = currentLook
  const form = new FormData(),
    id = peer
  form.set('dest', id)
  if (quote && data.body) form.set('quote', quote)
  for (let k in data) form.set(k, data[k])
  let msg = await localChat.api('send', form)
  playSound('MessageSent')
  if (msg.cost) balance -= msg.cost
  byId(id).last = msg
  render()
  if (id !== peer) return
  if (data.body) {
    $('form input').value = ''
    setQuote('')
  }
  updateMic()
  let log = $('#log')
  log.insertAdjacentHTML('beforeend', bubble(msg))
  animate(log)
  log.scrollTop = log.scrollHeight
  if (data.file)
    log
      .querySelectorAll('img,video')
      .forEach(
        (el) =>
          (el.onload = el.onloadedmetadata =
            () => (log.scrollTop = log.scrollHeight)),
      )
}
async function microphone() {
  if (rec) {
    stopRecording(false)
    updateMic()
    return
  }
  let stream,
    id = peer
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    if (id !== peer) {
      stream.getTracks().forEach((t) => t.stop())
      return
    }
    const recorder = (rec = new MediaRecorder(stream)),
      chunks = []
    recorder.ondataavailable = (e) => chunks.push(e.data)
    recorder.onstop = () => {
      if (peer === id)
        send({
          file: new File(
            chunks,
            'Голосовое.' + (recorder.mimeType.includes('mp4') ? 'm4a' : 'webm'),
            { type: recorder.mimeType },
          ),
        })
    }
    playSound('begin_record')
    recorder.start()
    updateMic()
    notice('Идёт запись. Нажмите ещё раз для отправки.')
  } catch {
    stream?.getTracks().forEach((t) => t.stop())
    rec = null
    notice('Не удалось включить микрофон')
  }
}
function upload(accept, callback) {
  let input = $('#upload')
  input.accept = accept
  input.value = ''
  input.onchange = () => {
    if (input.files[0]) callback(input.files[0])
  }
  input.click()
}
const papers = [
  ['Классика', '#dbddbb,#6ba587,#d5d88d,#88b884'],
  ['Сирень', '#b89bea,#a2d4ef,#ffb4c9'],
  ['Закат', '#ffce97,#eb9498,#ae87da'],
  ['Лагуна', '#b2e8de,#7abce7,#789ddb'],
  ['Мята', '#e1efc9,#78d6b7,#56aba9'],
  ['Зелёный', '#dbedb6,#a4d7b7,#dcedaf'],
  ['Белый', '#f3f4f6,#f3f4f6'],
  ['Ночь', '#26375c,#54467d,#213553'],
  ['Telegram', 'bg.jpeg'],
  ['Ромашки', 'camomile.jpg'],
  ['Размытие', 'camomile_blurred.jpg'],
  ['Голубой', '#e0e9f5,#c1d5e9 55%,#dce6f2'],
]
function paperStyle(i) {
  if (i === 0)
    return 'radial-gradient(ellipse at 0 0,#dbddbb,transparent 70%),radial-gradient(ellipse at 100% 15%,#6ba587,transparent 65%),radial-gradient(ellipse at 80% 100%,#d5d88d,transparent 65%),#88b884'

  const val = papers[i]?.[1] || papers[0][1]
  return val.startsWith('#')
    ? 'linear-gradient(125deg,' + val + ')'
    : 'url(ios/' + val + ') center/cover no-repeat'
}
function applyPaper() {
  main.style.background = wallpaper()
  main.classList.toggle('picture', [9, 10].includes(state.paper))
}
function wallpaper() {
  return paperStyle(state.paper ?? Number(!!state.dusk))
}
function paperPicker() {
  modal(
    'Фон чата',
    '<div class="papers">' +
      papers
        .map(([title, colors], i) =>
          btn(
            'paper:' + i,
            '<span class="' +
              ([9, 10].includes(i) ? 'picture' : '') +
              '" style="background:' +
              paperStyle(i) +
              '"><b>Привет!</b><b>Как дела?</b></span>' +
              title +
              (i === (state.paper ?? Number(!!state.dusk)) ? ' ✓' : ''),
          ),
        )
        .join('') +
      '</div>',
  )
}
function reactionMarkup(k) {
  return state.reactions[k]
    ? '<span class="reaction">' + esc(state.reactions[k]) + '</span>'
    : ''
}
function react(emoji) {
  const k = focusMessage.dataset.key
  state.reactions[k] = state.reactions[k] === emoji ? '' : emoji
  persist()
  focusMessage.querySelector('.reaction')?.remove()
  focusMessage
    .querySelector('time')
    .insertAdjacentHTML('beforebegin', reactionMarkup(k))
  sheet.close()
}
function setQuote(t) {
  quote = t
  $('.quoting')?.remove()
  if (t)
    $('.composer').insertAdjacentHTML(
      'afterbegin',
      '<div class="quoting glass"><blockquote>' +
        esc(t) +
        '</blockquote>' +
        btn('cancelQuote', icon('close'), '', 'Отменить ответ') +
        '</div>',
    )
}
let pressTimer, tap
function cancelPress() {
  clearTimeout(pressTimer)
}
for (const event of [
  'pointerup',
  'pointercancel',
  'pointermove',
  'pointerleave',
])
  main.addEventListener(event, cancelPress)
main.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.bubble')
  if (!el || e.target.closest('audio,video,a,.sticker')) return
  cancelPress()
  pressTimer = setTimeout(() => messageActions(e), 440)
})
main.addEventListener('click', (e) => {
  const el = e.target.closest('.bubble')
  if (!el || e.target.closest('audio,video,a,.sticker')) return
  if (e.target.closest('.reaction')) return messageActions(e)
  if (tap?.el === el && performance.now() - tap.time < 340) {
    focusMessage = el
    react('❤️')
    tap = null
  } else tap = { el, time: performance.now() }
})
main.addEventListener('contextmenu', (e) => {
  if (
    e.target.closest('.bubble') &&
    !e.target.closest('audio,video,a,.sticker')
  ) {
    e.preventDefault()
    cancelPress()
    messageActions(e)
  }
})
function messageActions(e) {
  const el = e.target.closest('.bubble')
  if (!el || e.target.closest('audio,video,a,.sticker')) return
  focusMessage = el
  modal(
    'Сообщение',
    '<div class="emojis">' +
      ['❤️', '👍', '🔥', '👏', '😂', '😍']
        .map((x) => btn('react:' + x, x))
        .join('') +
      '</div>' +
      group(line('answer', 'Ответить', 'reply')),
  )
}
const accents = [
  '#0088ff',
  '#0098c7',
  '#34af74',
  '#904ae2',
  '#e64683',
  '#ef7721',
]
let draftPhoto = ''
function preferences() {
  const root = document.documentElement
  root.style.setProperty('--blue', accents[state.accent || 0])
  root.style.setProperty('--textSize', (state.textSize || 17) + 'px')
  document.body.classList.toggle('plain', !!state.noPattern)
  document.body.classList.toggle('still', !!state.still)
  document.body.classList.toggle('private', !!state.hidePreview)
}
function toggle(action, title, on) {
  return btn(
    action,
    '<span>' +
      title +
      '</span><span class="switch ' +
      (on ? 'on' : '') +
      '"></span>',
    'switchRow',
    title + (on ? ', включено' : ', выключено'),
  )
}
function settings() {
  return (
    headerBar('Настройки', '<span></span>', btn('profile', 'Изм.', 'blue')) +
    '<div class="profile settingsHead">' +
    btn('profile', avatar(me), '', 'Редактировать профиль') +
    '<h2>' +
    esc(me.name) +
    '</h2><small>@' +
    esc(me.login) +
    '</small>' +
    (me.bio ? '<p>' + esc(me.bio) + '</p>' : '') +
    '</div>' +
    group(
      line('profile', 'Мой профиль', 'user-filled') +
        line('chat:0', 'Избранное', 'saved-messages-filled', '#339bf6') +
        line('market', 'Магазин подарков', 'gift-filled', '#ff375f') +
        line(
          'account',
          'Мои звёзды',
          'star',
          '#ff9f0a',
          '<small>' + stars(balance) + '</small>',
        ),
    ) +
    group(
      line('privacy', 'Конфиденциальность', 'lock-filled', '#8e8e93') +
        line('appearance', 'Оформление', 'palette', '#007aff') +
        line('theme', 'Фон чата', 'camera', '#34c759') +
        line('stickers', 'Стикеры', 'smile-filled', '#ff9500') +
        line('folders', 'Папки с чатами', 'folder-filled', '#339bf6'),
    ) +
    group(
      line('collection', 'Подарки и блокчейн', 'gift', '#af52de') +
        toggle('demo', 'Демочаты', !state.hide),
    ) +
    shelf() +
    note('Giftgram · На этом устройстве')
  )
}
function appearance() {
  modal(
    'Оформление',
    '<div class="paperSample"><div>Привет! Как дела?</div><div>Всё отлично 👍</div></div>' +
      group(
        '<div class="sizing"><span>А</span><input type="range" min="14" max="23" value="' +
          (state.textSize || 17) +
          '" aria-label="Размер текста"><strong>А</strong></div><div class="swatches">' +
          accents
            .map((a, i) =>
              btn(
                'accent:' + i,
                '<span style="background:' +
                  a +
                  '">' +
                  ((state.accent || 0) === i ? '✓' : '') +
                  '</span>',
                '',
                'Цвет ' + (i + 1),
              ),
            )
            .join('') +
          '</div>',
      ) +
      group(
        line('theme', 'Фон чата', 'camera') +
          toggle('pattern', 'Узор на фоне', !state.noPattern) +
          toggle('effects', 'Анимации', !state.still) +
          toggle('sounds', 'Звуки в чате', !!state.sounds),
      ),
  )
  $('.paperSample').style.background = wallpaper()
  $('.paperSample').classList.toggle('picture', [9, 10].includes(state.paper))
  $('.sizing input').oninput = (e) => {
    state.textSize = +e.target.value
    preferences()
    persist()
  }
}
function privacy() {
  modal(
    'Конфиденциальность',
    group(
      toggle('preview', 'Показывать текст в списке чатов', !state.hidePreview),
    ) +
      note(
        'Переписка и профиль хранятся в этом браузере. Отправленные сообщения видны только на этом устройстве.',
      ),
  )
}
function profile() {
  draftPhoto = me.photo || ''
  modal(
    'Профиль',
    '<div class="editing"><div class="profile">' +
      btn('portrait', avatar(me), '', 'Фото') +
      '</div>' +
      btn('portrait', 'Изменить фотографию', 'changePhoto') +
      group(
        '<label><input id="name" aria-label="Имя" maxlength="45" placeholder="Имя" value="' +
          esc(me.firstName || me.name) +
          '"></label><label><input id="surname" aria-label="Фамилия" maxlength="45" placeholder="Фамилия" value="' +
          esc(me.surname) +
          '"></label>',
      ) +
      group(
        '<label><textarea rows="2" maxlength="160" id="bio" placeholder="О себе">' +
          esc(me.bio) +
          '</textarea></label>',
      ) +
      '<p>Расскажите немного о себе.</p>' +
      group(
        '<label><span>Имя пользователя</span><input id="login" aria-label="Имя пользователя" maxlength="30" placeholder="@username" value="@' +
          esc(me.login) +
          '"></label>',
      ) +
      btn('removePhoto', 'Удалить фото', 'removePhoto') +
      '</div>',
  )
  $('dialog header').innerHTML =
    btn('close', 'Отмена', 'blue') +
    '<strong>Профиль</strong>' +
    btn('save', 'Готово', 'blue done')
  $('.removePhoto').hidden = !draftPhoto
}
function updatePhoto(photo) {
  if (!$('.editing')) return
  draftPhoto = photo
  $('.editing .profile button').innerHTML = avatar({ ...me, photo })
  $('.removePhoto').hidden = !photo
}
async function action(a) {
  const [op, ...parts] = a.split(':'),
    v = parts.join(':'),
    c = byId(v)
  if (
    [
      'market',
      'stickers',
      'gift',
      'chat',
      'account',
      'details',
      'tab',
    ].includes(op)
  )
    await catalogReady
  switch (op) {
    case 'tab':
      tab = +v
      edit = false
      render(true)
      break
    case 'edit':
      edit = !edit
      render()
      break
    case 'folder':
      folder = v
      render(true)
      break
    case 'options':
      modal(
        c.name,
        group(
          line(
            'pin:' + v,
            pinned(c) ? 'Открепить' : 'Закрепить',
            'pin-filled',
          ) +
            line(
              'archive:' + v,
              state.archive.includes(c.id) ? 'Вернуть из архива' : 'В архив',
              'archive',
            ),
        ),
      )
      break
    case 'pin':
    case 'archive': {
      let arr = op === 'pin' ? state.pins : state.archive
      if (arr.includes(c.id)) arr.splice(arr.indexOf(c.id), 1)
      else arr.push(c.id)
      persist()
      sheet.close()
      render()
      break
    }
    case 'chat':
      await openChat(v)
      break
    case 'back':
      leave()
      render()
      break
    case 'older': {
      const rows = await localChat.api('chat/' + peer + '?before=' + oldest)
      const log = $('#log'),
        height = log.scrollHeight
      log.firstChild.remove()
      log.insertAdjacentHTML(
        'afterbegin',
        (rows.length === 50
          ? btn('older', 'Показать ещё', 'date')
          : sample(byId(peer))) + rows.map(bubble).join(''),
      )
      oldest = rows[0]?.id
      animate(log)
      log.scrollTop = log.scrollHeight - height
      break
    }
    case 'details':
      tab = 2
      render()
      details()
      break
    case 'findText':
      findInChat(false)
      break
    case 'attachInfo':
      findInChat(true)
      break
    case 'jump': {
      const el = $('#log').querySelectorAll('.bubble,.parcel')[+v]
      sheet.close()
      el.scrollIntoView({ block: 'center' })
      el.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 500 })
      break
    }
    case 'attach':
      upload('', (file) => send({ file }))
      break
    case 'send':
      $('form').requestSubmit()
      break
    case 'mic':
      await microphone()
      break
    case 'close':
      sheet.close()
      break
    case 'contacts':
    case 'search': {
      modal(
        op === 'search' ? 'Поиск' : 'Новое сообщение',
        '<input class="search" placeholder="Чаты и контакты"><div id="hits"></div>',
      )
      let input = $('.search')
      input.oninput = () =>
        ($('#hits').innerHTML =
          visible()
            .filter((c) =>
              (c.name + ' ' + (c.last?.body || c.text))
                .toLowerCase()
                .includes(input.value.toLowerCase()),
            )
            .map((c) => row(c, true))
            .join('') || note('Ничего не найдено'))
      input.oninput()
      input.focus()
      break
    }
    case 'uploadStory':
      upload('image/*', (file) => {
        if (storyPhoto) URL.revokeObjectURL(storyPhoto)
        storyPhoto = URL.createObjectURL(file)
        render()
        action('story:1')
      })
      break
    case 'story':
      if (!state.seen.includes(c.id)) {
        state.seen.push(c.id)
        persist()
        render()
      }
      modal(
        c.id === 1 ? 'Моя история' : c.name,
        '<span class="story-progress"></span><img class="story" data-story="story:' +
          v +
          '" src="' +
          (c.id === 1 ? storyPhoto : c.image) +
          '">' +
          (c.id === 1
            ? note('Видна только вам до перезагрузки страницы.')
            : btn('chat:' + v, 'Написать', 'primary')),
      )
      break
    case 'market':
    case 'stickers':
      picker(op === 'market')
      break
    case 'account':
      if ($('.store')) marketY = sheet.scrollTop
      account()
      break
    case 'copyCode':
      try {
        await navigator.clipboard.writeText(localChat.code)
        $('dialog .primary').textContent = 'Скопировано'
      } catch {
        $('.code').select()
      }
      break
    case 'buy': {
      const g = giftBy(v),
        dest = recipient
      if (spending || dest === null || !g || balance < g.stars) return
      spending = true
      try {
        if (dest !== peer || tab !== 2) await openChat(dest)
        if (peer === dest) await send({ gift: v, cost: g.stars })
      } finally {
        spending = false
        balance = await localChat.balance()
      }
      break
    }
    case 'pack':
      showStickers(v)
      break
    case 'sounds':
      state.sounds = !state.sounds
      persist()
      appearance()
      playSound('MessageSent')
      break
    case 'customize':
      beginDesign(v)
      break
    case 'designTab':
      changeTab(+v)
      break
    case 'pickDesign':
      pickDesign(+v)
      break
    case 'designCancel':
      giftDetail(editor.gift.id)
      break
    case 'designDone':
      currentLook = encodeLook(editor.active)
      giftDetail(editor.gift.id)
      break
    case 'gift':
      if (!sheet.open) recipient = peer !== null && tab === 2 ? peer : null
      currentLook = parts[1] || ''
      giftDetail(parts[0])
      break
    case 'filter':
      filter = v
      gallery()
      sheet.scrollTop = 0
      break
    case 'restore':
      market(true)
      break
    case 'color':
      state.color = ((state.color ?? 1) + 1) % tones.length
      persist()
      render()
      break
    case 'favorite':
      state.favorites = state.favorites.includes(v)
        ? state.favorites.filter((id) => id !== v)
        : [v, ...state.favorites]
      persist()
      $('.love').outerHTML = favoriteButton(v)
      render()
      break
    case 'select':
      recipient = null
      modal(
        'Получатель',
        visible()
          .map((x) =>
            btn('recipient:' + x.id + ':' + v, avatar(x) + esc(x.name), 'line'),
          )
          .join(''),
      )
      break
    case 'recipient':
      recipient = +parts[0]
      giftDetail(parts[1])
      break
    case 'react':
      react(v)
      break
    case 'answer':
      sheet.close()
      setQuote(
        focusMessage
          .querySelector('.messageBody')
          .innerText.trim()
          .slice(0, 100) || 'Вложение',
      )
      $('form input').focus()
      break
    case 'cancelQuote':
      setQuote('')
      break
    case 'choose':
      await choose(v)
      break
    case 'to':
      const dest = +parts.shift()
      if (dest !== peer || tab !== 2) await openChat(dest)
      await send({ gift: parts.join(':') })
      break
    case 'collection':
      location.href = new URL('gifts.html', document.baseURI)
      break
    case 'removePhoto':
      updatePhoto('')
      break
    case 'privacy':
      privacy()
      break
    case 'preview':
      state.hidePreview = !state.hidePreview
      persist()
      preferences()
      privacy()
      break
    case 'appearance':
      appearance()
      break
    case 'accent':
      state.accent = +v
      persist()
      preferences()
      appearance()
      break
    case 'pattern':
      state.noPattern = !state.noPattern
      persist()
      preferences()
      appearance()
      break
    case 'effects':
      state.still = !state.still
      persist()
      preferences()
      appearance()
      break
    case 'folders':
      modal(
        'Папки с чатами',
        group(
          [
            'Все',
            'Личные',
            'Группы',
            'Каналы',
            ...(state.archive.length ? ['Архив'] : []),
          ]
            .map((f) => line('goFolder:' + f, f, 'folder-filled'))
            .join(''),
        ),
      )
      break
    case 'goFolder':
      sheet.close()
      tab = 2
      folder = v
      render(true)
      break
    case 'profile':
      profile()
      break
    case 'portrait':
      upload('image/*', async (f) => {
        const im = await createImageBitmap(f),
          canvas = document.createElement('canvas'),
          s = Math.min(im.width, im.height)
        canvas.width = canvas.height = 320
        canvas
          .getContext('2d')
          .drawImage(
            im,
            (im.width - s) / 2,
            (im.height - s) / 2,
            s,
            s,
            0,
            0,
            320,
            320,
          )
        updatePhoto(canvas.toDataURL('image/jpeg', 0.9))
      })
      break
    case 'save':
      const firstName = $('#name').value.trim() || me.firstName || me.name,
        surname = $('#surname').value.trim()
      me = await localChat.api('profile', {
        photo: draftPhoto,
        firstName,
        surname,
        name: [firstName, surname].filter(Boolean).join(' '),
        login: $('#login').value.trim().replace(/^@+/, '') || me.login,
        bio: $('#bio').value.trim(),
      })
      sheet.close()
      render()
      break
    case 'demo':
      state.hide = !state.hide
      folder = 'Все'
      persist()
      leave()
      render()
      break
    case 'theme':
      paperPicker()
      break
    case 'paper':
      state.paper = +v
      persist()
      applyPaper()
      sheet.close()
      notice('Фон изменён')
      break
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]')
  if (b) {
    e.preventDefault()
    action(b.dataset.act).catch((err) => {
      console.error(err)
      notice(
        err.message === 'Недостаточно звёзд'
          ? err.message
          : 'Не удалось выполнить действие',
      )
    })
  } else if (e.target.matches('.sticker'))
    players.get(e.target)?.goToAndPlay(0, true)
})
sheet.onclick = (e) => {
  if (e.target === sheet && e.clientY < sheet.getBoundingClientRect().top)
    sheet.close()
}
const catalogReady = Promise.all(
  [
    fetch('catalog.json?v=6')
      .then((r) => r.json())
      .then((list) => {
        catalog = list
      }),
    fetch('ios/stickers.json?v=6')
      .then((r) => r.json())
      .then((list) => {
        stickers = list
      }),
    localChat.balance().then((n) => {
      balance = n
    }),
    fetch('nft/variants.json?v=6')
      .then((r) => r.json())
      .then((index) => {
        variants = index
      }),
  ].map((task) =>
    task.catch(() =>
      notice('Часть каталога не загрузилась. Обновите страницу.'),
    ),
  ),
)
async function init() {
  preferences()
  me = await localChat.api('guest')
  render()
  await catalogReady
  if ($('.store')) gallery()
  await Promise.all(
    chats.map(
      async (c) => (c.last = (await localChat.api('chat/' + c.id)).at(-1)),
    ),
  )
  render()
  if (peer === null && tab === 2 && matchMedia('(min-width:761px)').matches)
    openChat(state.hide ? 0 : 2)
}

// Keep chat gestures separate from vertical scrolling and the horizontal story strip.
let gesture, exposed
function dismissTools() {
  if (!exposed) return
  const { row, tools } = exposed
  row.style.transition = 'transform .2s ease-out'
  row.style.transform = ''
  setTimeout(() => tools.remove(), 200)
  exposed = null
}
screenEl.addEventListener('scroll', () => {
  screenEl.classList.toggle('scrolled', screenEl.scrollTop > 5)
  const strip = $('.strip')
  if (strip) {
    const fraction = Math.min(screenEl.scrollTop / 90, 1)
    strip.style.transform = 'scale(' + (1 - fraction * 0.32) + ')'
    strip.style.opacity = 1 - fraction
  }
  dismissTools()
})
document.addEventListener(
  'click',
  (e) => {
    if (!exposed) return
    if (exposed.row.contains(e.target)) e.stopPropagation()
    dismissTools()
  },
  true,
)
document.addEventListener(
  'touchstart',
  (e) => {
    if (sheet.open || e.touches.length !== 1) return
    const row = e.target.closest('section>.row')
    const back = e.target.closest('#log') && innerWidth <= 760
    if (!back && (!row || tab !== 2 || edit || exposed)) return
    const { clientX: x, clientY: y } = e.touches[0]
    gesture = { row, back, x, y, dx: 0 }
  },
  { passive: true },
)
document.addEventListener(
  'touchmove',
  (e) => {
    if (!gesture) return
    const { row, back, x, y } = gesture
    const t = e.touches[0],
      dx = t.clientX - x
    if (!gesture.dx && Math.abs(t.clientY - y) > Math.abs(dx)) {
      gesture = null
      return
    }
    if (!gesture.dx && Math.abs(dx) < 9) return
    if (back) {
      gesture.dx = Math.max(0, dx)
      main.style.transform = 'translateX(' + gesture.dx + 'px)'
    } else if (dx < 0 || gesture.dx) {
      if (!exposed) {
        const id = row.dataset.act.split(':')[1]
        const tools = document.createElement('div')
        tools.className = 'row-tools'
        tools.style.height = row.offsetHeight + 'px'
        tools.innerHTML =
          btn(
            'pin:' + id,
            icon('pin-filled') + (pinned(byId(id)) ? 'Открепить' : 'Закрепить'),
          ) +
          btn(
            'archive:' + id,
            icon('archive') +
              (state.archive.includes(+id) ? 'Вернуть' : 'В архив'),
          )
        row.before(tools)
        exposed = { row, tools }
      }
      gesture.dx = Math.min(0, Math.max(-160, dx))
      row.style.transition = 'none'
      row.style.transform = 'translateX(' + gesture.dx + 'px)'
    }
  },
  { passive: true },
)
function release(cancelled) {
  if (!gesture) return
  const { dx, back, row } = gesture
  gesture = null
  if (back && dx) {
    const close = !cancelled && dx > innerWidth * 0.28
    main.style.transform = ''
    main.animate(
      [
        { transform: 'translateX(' + dx + 'px)' },
        { transform: close ? 'translateX(100%)' : 'none' },
      ],
      { duration: 165, easing: 'ease-out' },
    ).onfinish = () => {
      if (close) leave()
    }
  } else if (exposed) {
    if (cancelled || dx > -55) dismissTools()
    else {
      row.style.transition = 'transform .18s ease-out'
      row.style.transform = 'translateX(-160px)'
    }
  }
}
document.addEventListener('touchend', () => release(false))
document.addEventListener('touchcancel', () => release(true))
function stepStory(offset) {
  const current = $('.story')
  if (!current) return
  const items = Array.from($('.strip').querySelectorAll('[data-act^="story:"]'))
  const next =
    items[
      items.findIndex((b) => b.dataset.act === current.dataset.story) + offset
    ]
  if (next) action(next.dataset.act)
  else sheet.close()
}
sheet.addEventListener('animationend', (e) => {
  if (e.animationName === 'progress') stepStory(1)
})
sheet.addEventListener('click', (e) => {
  if (e.target.matches('.story'))
    stepStory(e.offsetX < e.target.width * 0.32 ? -1 : 1)
})
init()
