// The catalog is public. A selection stores only stable IDs, never artwork or markup.
let variants = { models: {}, colors: [], symbols: [] }
let currentLook = '',
  editor
const modelsFor = (id) => variants.models[id] || []
function resolveLook(id, code) {
  if (!code) return null
  const [mid, bid, sid] = code.split('~')
  const model = modelsFor(id).find((m) => m.id === mid)
  const color = variants.colors.find((c) => String(c.id) === bid)
  const symbol = variants.symbols.find((s) => s.id === sid)
  return model && color ? { model, color, symbol } : null
}
function encodeLook({ model, color, symbol }) {
  return [model.id, color.id, symbol?.id || ''].join('~')
}
function modelImage(model) {
  return 'nft/models/' + model.id + (model.png ? '.png' : '.webp')
}
function lookStyle(look, g) {
  if (!look) return tone(catalog.indexOf(g))
  const { color, symbol } = look
  return (
    '--tone:radial-gradient(ellipse at 50% 40%,' +
    color.center +
    ',' +
    color.edge +
    ');--ink:' +
    color.pattern +
    (symbol ? ';--motif:url(nft/symbols/' + symbol.id + '.png)' : '')
  )
}
function giftArt(g, look) {
  const key = look ? 'nft/models/' + look.model.id : 'tgs/' + g.id
  const still = look ? modelImage(look.model) : 'webp/' + g.id + '.webp'
  return (
    (look?.symbol ? '<span class="motif" aria-hidden="true"></span>' : '') +
    '<span class="sticker" style="background-image:url(' +
    still +
    ')" data-path="' +
    key +
    '.tgs"></span>'
  )
}
function designLine(g, look) {
  if (!modelsFor(g.id).length) return ''
  const summary = look
    ? look.model.name +
      ' · ' +
      look.color.name +
      (look.symbol ? ' · ' + look.symbol.name : '')
    : modelsFor(g.id).length +
      ' ' +
      plural(modelsFor(g.id).length, ['модель', 'модели', 'моделей'])
  return btn(
    'customize:' + g.id,
    icon('palette') +
      '<span>Оформление подарка<small>' +
      esc(summary) +
      '</small></span><b>›</b>',
    'designLine',
  )
}
function plural(n, forms) {
  return forms[
    n % 100 >= 11 && n % 100 <= 14
      ? 2
      : n % 10 === 1
        ? 0
        : n % 10 >= 2 && n % 10 <= 4
          ? 1
          : 2
  ]
}
const designTabs = ['Модель', 'Фон', 'Символ']
function beginDesign(id) {
  const gift = giftBy(id),
    models = modelsFor(id)
  if (!models.length) return
  const active = resolveLook(id, currentLook) || {
    model: models[0],
    color: variants.colors[1],
    symbol: variants.symbols[0],
  }
  editor = { gift, models, active, tab: 0 }
  modal(
    '',
    '<div class="designer"><div class="stage"></div><div class="designerTools"><div id="designTabs"></div><input type="search" class="search" placeholder="Поиск" aria-label="Поиск по вариантам"></div><div id="choiceList"></div></div>',
  )
  $('dialog header').innerHTML =
    btn('designCancel', 'Отмена', 'blue') +
    '<strong>' +
    esc(gift.name) +
    '</strong>' +
    btn('designDone', 'Готово', 'blue done')
  $('.designer input').oninput = drawChoices
  changeTab(0)
}
function drawPreview() {
  const { gift, active, tab } = editor,
    stage = $('.stage')
  stage.style.cssText = lookStyle(active, gift)
  stage.innerHTML =
    giftArt(gift, active) +
    '<b>' +
    esc(
      [
        active.model.name,
        active.color.name,
        active.symbol?.name || 'Без символа',
      ][tab],
    ) +
    '</b>'
  animate(stage)
}
function changeTab(i) {
  editor.tab = i
  $('#designTabs').innerHTML = designTabs
    .map((s, n) => btn('designTab:' + n, s, n === i ? 'chosen' : ''))
    .join('')
  $('.designer input').value = ''
  sheet.scrollTop = 0
  drawPreview()
  drawChoices()
}
function optionsFor(tab) {
  return [
    editor.models,
    variants.colors,
    [{ id: 'none', name: 'Без символа' }, ...variants.symbols],
  ][tab]
}
function drawChoices() {
  const { active, tab } = editor
  const q = $('.designer input').value.trim().toLowerCase(),
    list = optionsFor(tab)
  const selected =
    [active.model, active.color, active.symbol][tab]?.id ?? 'none'
  const choices = list
    .map((item, i) => {
      if (q && !item.name.toLowerCase().includes(q)) return ''
      let art
      if (tab === 0)
        art =
          '<img loading="lazy" decoding="async" src="' +
          modelImage(item) +
          '" alt="">'
      if (tab === 1)
        art =
          '<span class="swatch" style="background:radial-gradient(' +
          item.center +
          ',' +
          item.edge +
          ')"></span>'
      if (tab === 2)
        art = i
          ? '<img loading="lazy" decoding="async" src="nft/symbols/' +
            item.id +
            '.png" alt="">'
          : icon('close')
      return btn(
        'pickDesign:' + i,
        art + '<span>' + esc(item.name) + '</span>',
        selected === item.id ? 'choice marked' : 'choice',
        item.name,
      )
    })
    .join('')
  $('#choiceList').innerHTML = choices || note('Нет совпадений')
}
function pickDesign(i) {
  const { tab, active } = editor
  const entry = optionsFor(tab)[i]
  active[['model', 'color', 'symbol'][tab]] = entry.id === 'none' ? null : entry
  $('#choiceList .marked')?.classList.remove('marked')
  $('#choiceList [data-act="pickDesign:' + i + '"]').classList.add('marked')
  drawPreview()
  sheet.scrollTo({ top: 0, behavior: state.still ? 'instant' : 'smooth' })
}
function showStickers(group = 'Подборка') {
  const packs = ['Подборка', 'iOS', 'Web A', 'Web K']
  const highlights = [
    'ios/HandWaveEmoji',
    'webk/Cake',
    'settings/DuckCake',
    'ios/Celebrate',
    'webk/LoveLetter',
    'general/PartyPopper',
    'ios/GiftUnpack',
    'webk/UtyanStories',
    'ios/Diamond',
    'general/Flame',
    'ios/Football_Bouncing',
    'ios/Dice_Rolling',
    'ios/Basketball_Bouncing',
    'ios/BoostReplace',
    'webk/UtyanSearch',
    'webk/StarReaction',
  ]
  const list =
    group === packs[0]
      ? highlights.filter((k) => stickers.includes(k))
      : stickers.filter(
          (k) =>
            (k.startsWith('ios/')
              ? 'iOS'
              : k.startsWith('webk/')
                ? 'Web K'
                : 'Web A') === group,
        )
  modal(
    'Стикеры',
    '<div class="packTabs">' +
      packs
        .map((p) => btn('pack:' + p, p, p === group ? 'chosen' : ''))
        .join('') +
      '</div><div class="grid stickerPack">' +
      list
        .map((s) =>
          btn(
            'choose:asset:' + s,
            motion('telegram/tgs/' + s),
            '',
            s.split('/').pop(),
          ),
        )
        .join('') +
      '</div>',
  )
}
function playSound(name) {
  if (state.sounds) new Audio('ios/' + name + '.mp3').play().catch(() => {})
}
