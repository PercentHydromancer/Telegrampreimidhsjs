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
  const preview = m
    ? m.body ||
      m.filename ||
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
        : (!m && !c.id && !state.hide ? '<img src="' + lake + '"> ' : '') +
          esc(preview)) +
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
    'row',
    c.name,
  )
}
function headerBar(title, left = '', right = '') {
  return (
    '<header>' + left + '<strong>' + title + '</strong>' + right + '</header>'
  )
}
function line(action, label, ic, color = '#0088ff', tail = '') {
  return btn(
    action,
    icon(ic).replace('<i ', '<i style="background:' + color + '" ') +
      '<span>' +
      label +
      '</span>' +
      tail,
    'line',
  )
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
    html =
      headerBar('Настройки', '<span></span>', btn('profile', 'Изм.', 'glass')) +
      '<div class="profile">' +
      btn('profile', avatar(me), '', 'Фото профиля') +
      '<h2>' +
      esc(me.name) +
      '</h2><small>@' +
      esc(me.login) +
      '</small><p>' +
      esc(me.bio) +
      '</p></div>' +
      group(
        line('profile', 'Изменить профиль', 'user-filled', '#278aff') +
          line('chat:0', 'Избранное', 'saved-messages-filled'),
      ) +
      group(
        line('market', 'Магазин подарков', 'gift-filled', '#fc4165') +
          line('collection', 'Подарки и блокчейн', 'folder-filled', '#9158eb') +
          line('stickers', 'Стикеры', 'smile-filled', '#fc9538'),
      ) +
      group(
        line(
          'demo',
          'Демочаты',
          'message-read',
          '#31bb60',
          '<small>' + (state.hide ? 'Выкл.' : 'Вкл.') + '</small>',
        ) + line('theme', 'Фон чата', 'camera', '#4879ff'),
      ) +
      note(
        'Giftgram · Локальная версия. Сообщения и файлы остаются в этом браузере. Подарки и блокчейн виртуальные.',
      )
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
      return
    }
    try {
      const r = await fetch(el.dataset.path)
      const animationData = await new Response(
        r.body.pipeThrough(new DecompressionStream('gzip')),
      ).json()
      if (!el.isConnected || players.has(el)) return
      const player = lottie.loadAnimation({
        container: el,
        renderer: 'canvas',
        loop: false,
        autoplay: !matchMedia('(prefers-reduced-motion: reduce)').matches,
        animationData,
      })
      el.style.backgroundImage = 'none'
      players.set(el, player)
    } catch {}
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
  sheet.innerHTML = ''
  animate(sheet)
}
function gallery(q = '') {
  const featured = [
    'Plush Pepe',
    'Durov’s Cap',
    'Heart Locket',
    'Toy Bear',
    'Eternal Rose',
    'Diamond Ring',
  ]
  const gifts = catalog
    .filter((g) => g.name.toLowerCase().includes(q.toLowerCase()))
    .sort(
      (a, b) =>
        ((featured.indexOf(a.name) + 7) % 7) -
        ((featured.indexOf(b.name) + 7) % 7),
    )
  $('#results').innerHTML =
    '<div class="grid">' +
    gifts
      .map((g) =>
        btn(
          'gift:' + g.id,
          '<img alt="" loading="lazy" src="webp/' +
            g.id +
            '.webp">' +
            esc(g.name),
        ),
      )
      .join('') +
    '</div>'
}
function picker(isGift) {
  modal(
    isGift ? 'Подарки' : 'Стикеры',
    (isGift ? '<input class="search" placeholder="Поиск подарков">' : '') +
      '<div id="results"></div>',
  )
  if (isGift) {
    gallery()
    $('.search').oninput = (e) => gallery(e.target.value)
  } else {
    $('#results').innerHTML =
      '<div class="grid">' +
      stickers
        .map((s) =>
          btn('choose:asset:' + s, motion('telegram/tgs/' + s), '', s),
        )
        .join('') +
      '</div>'
    animate(sheet)
  }
}
function choose(id) {
  if (peer !== null && tab === 2) return send({ gift: id })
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
    let asset = m.gift.startsWith('asset:')
    let path = asset ? 'telegram/tgs/' + m.gift.slice(6) : 'tgs/' + m.gift
    body =
      motion(path).replace(
        'class="sticker"',
        'class="sticker" style="background-image:url(webp/' +
          (asset ? '' : m.gift) +
          '.webp)"',
      ) + (asset ? '' : esc(catalog.find((g) => g.id === m.gift)?.name))
    if (asset) body = motion(path)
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
    '<div class="bubble ' +
    (m.sender ? 'out' : '') +
    '">' +
    body +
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
  return '<span class="date">Демочат</span>' + messages.map(bubble).join('')
}
function stopRecording(discard = true) {
  if (!rec) return
  if (discard) rec.onstop = null
  rec.stop()
  rec.stream.getTracks().forEach((t) => t.stop())
  rec = null
}
function leave() {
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
  main.className = state.dusk ? 'dusk' : ''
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
    btn('attach', icon('attach'), 'glass circle', 'Прикрепить файл') +
    '<form class="glass"><input placeholder="Сообщение" autocomplete="off">' +
    btn('market', icon('gift'), '', 'Подарок') +
    btn('stickers', icon('smile'), '', 'Стикеры') +
    '</form>' +
    btn('mic', icon('microphone'), 'glass circle', 'Голосовое сообщение') +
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
    : icon(typing ? 'arrow-up-circle-filled' : 'microphone')
  b.classList.toggle('blue', typing)
}
async function send(data) {
  if (!data.body && !data.file && !data.gift) return
  sheet.close()
  const form = new FormData(),
    id = peer
  form.set('dest', id)
  for (let k in data) form.set(k, data[k])
  let msg = await localChat.api('send', form)
  byId(id).last = msg
  render()
  if (id !== peer) return
  if (data.body) $('form input').value = ''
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
function profile() {
  modal(
    'Профиль',
    group(
      '<label class="line"><input id="name" maxlength="45" placeholder="Имя" value="' +
        esc(me.name) +
        '"></label><label class="line">@<input id="login" maxlength="30" value="' +
        esc(me.login) +
        '"></label><label class="line"><input id="bio" maxlength="160" placeholder="О себе" value="' +
        esc(me.bio) +
        '"></label>' +
        line('portrait', 'Изменить фото', 'camera'),
    ) + btn('save', 'Готово', 'primary'),
  )
}
async function action(a) {
  const [op, ...parts] = a.split(':'),
    v = parts.join(':'),
    c = byId(v)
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
      modal(
        'Информация',
        '<div class="profile">' +
          avatar(byId(peer)) +
          '<h2>' +
          esc(byId(peer).name) +
          '</h2></div>' +
          note('Переписка хранится только на этом устройстве.') +
          btn('market', 'Отправить подарок', 'primary'),
      )
      break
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
    case 'gift':
      modal(
        catalog.find((g) => g.id === v).name,
        motion('tgs/' + v) +
          note('Виртуальный подарок Giftgram') +
          btn('choose:' + v, 'Отправить подарок', 'primary'),
      )
      break
    case 'choose':
      await choose(v)
      break
    case 'to':
      await openChat(parts.shift())
      await send({ gift: parts.join(':') })
      break
    case 'collection':
      location.href = new URL('gifts.html', document.baseURI)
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
        me = await localChat.api('profile', {
          photo: canvas.toDataURL('image/jpeg', 0.9),
        })
        render()
      })
      break
    case 'save':
      me = await localChat.api('profile', {
        name: $('#name').value.trim() || me.name,
        login: $('#login').value.trim() || me.login,
        bio: $('#bio').value,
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
      state.dusk = !state.dusk
      persist()
      main.classList.toggle('dusk', state.dusk)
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
      notice('Не удалось выполнить действие')
    })
  } else if (e.target.matches('.sticker'))
    players.get(e.target)?.goToAndPlay(0, true)
})
sheet.onclick = (e) => {
  if (e.target === sheet && e.clientY < sheet.getBoundingClientRect().top)
    sheet.close()
}
async function init() {
  me = await localChat.api('guest')
  render()
  ;[catalog, stickers] = await Promise.all(
    ['catalog.json', 'ios/stickers.json'].map((url) =>
      fetch(url).then((r) => r.json()),
    ),
  )
  await Promise.all(
    chats.map(
      async (c) => (c.last = (await localChat.api('chat/' + c.id)).at(-1)),
    ),
  )
  render()
  if (matchMedia('(min-width:761px)').matches) openChat(state.hide ? 0 : 2)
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
