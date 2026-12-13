// Device-only persistence for the GitHub Pages version.
const localChat = (() => {
  const profileKey = 'giftgram.pages.v1'
  let person = {
    id: 1,
    name: 'Мой профиль',
    login: 'local',
    photo: '',
    bio: '',
  }
  try {
    person = JSON.parse(localStorage.getItem(profileKey)) || person
  } catch {}
  const db = new Promise((resolve, reject) => {
    const open = indexedDB.open(profileKey, 2)
    open.onblocked = () =>
      notice('Закройте старые вкладки Giftgram для обновления')
    open.onupgradeneeded = (e) => {
      open.result.createObjectStore('wallet')
      if (e.oldVersion >= 1) return
      const messages = open.result.createObjectStore('messages', {
        keyPath: 'id',
        autoIncrement: true,
      })
      messages.createIndex('byChat', ['dest', 'id'])
    }
    open.onsuccess = () => {
      open.result.onversionchange = () => open.result.close()
      resolve(open.result)
    }
    open.onerror = () => reject(open.error)
  }).catch(() => null)
  const memory = []
  const codeKey = profileKey + '.code'
  let code = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  try {
    code = localStorage.getItem(codeKey) || code
    localStorage.setItem(codeKey, code)
  } catch {}
  const credits = fetch('grants.json', { cache: 'no-store' })
    .then((r) => r.json())
    .then((data) =>
      Number.isSafeInteger(data[code]) && data[code] > 0 ? data[code] : 0,
    )
    .catch(() => 0)
  async function balance() {
    const storage = await db,
      total = await credits
    if (!storage) return 0
    return new Promise((resolve) => {
      const r = storage.transaction('wallet').objectStore('wallet').get(code)
      r.onsuccess = () => resolve(Math.max(0, total - (r.result || 0)))
      r.onerror = () => resolve(0)
    })
  }
  async function history(dest, before = Number.MAX_SAFE_INTEGER, count = 50) {
    const storage = await db
    if (!storage)
      return memory
        .filter((m) => m.dest === dest && m.id < before)
        .slice(-count)
    return new Promise((resolve, reject) => {
      const index = storage
        .transaction('messages')
        .objectStore('messages')
        .index('byChat')
      const cursor = index.openCursor(
        IDBKeyRange.bound([dest, 0], [dest, before], false, true),
        'prev',
      )
      const rows = []
      cursor.onerror = () => reject(cursor.error)
      cursor.onsuccess = () => {
        const c = cursor.result
        if (!c || rows.length === count) {
          resolve(rows.reverse())
          return
        }
        rows.push(c.value)
        c.continue()
      }
    })
  }
  async function save(form) {
    const file = form.get('file')
    const row = {
      quote: form.get('quote') || '',
      sender: 1,
      dest: Number(form.get('dest')),
      created: Date.now(),
      body: form.get('body') || '',
      gift: form.get('gift') || '',
      look: form.get('look') || '',
      file,
      filename: file?.name || '',
      mime: file?.type || '',
    }
    const storage = await db
    const cost = Number(form.get('cost') || 0)
    if (!Number.isSafeInteger(cost) || cost < 0 || (cost && !storage))
      throw Error('Недостаточно звёзд')
    const total = cost ? await credits : 0
    if (!storage) {
      row.id = memory.length + 1
      memory.push(row)
      return row
    }
    return new Promise((resolve, reject) => {
      const t = storage.transaction(
        cost ? ['messages', 'wallet'] : ['messages'],
        'readwrite',
      )
      let r
      const add = () => {
        r = t.objectStore('messages').add(row)
      }
      if (cost) {
        const wallet = t.objectStore('wallet'),
          read = wallet.get(code)
        read.onsuccess = () => {
          const spent = read.result || 0
          if (total - spent < cost) {
            reject(Error('Недостаточно звёзд'))
            t.abort()
            return
          }
          wallet.put(spent + cost, code)
          row.cost = cost
          add()
        }
      } else add()
      t.oncomplete = () => resolve({ ...row, id: r.result })
      t.onabort = () =>
        reject(
          Error('Не удалось сохранить сообщение. Проверьте свободное место.'),
        )
    })
  }
  async function api(url, data) {
    if (url === 'guest') return person
    if (url === 'me') return { me: person, users: [person] }
    if (url === 'profile') {
      person = { ...person, ...data }
      try {
        localStorage.setItem(profileKey, JSON.stringify(person))
      } catch {
        notice('Профиль сохранён только до закрытия страницы')
      }
      return person
    }
    if (url === 'recent') {
      if (!(await db))
        notice(
          'Хранилище недоступно. Сообщения останутся до закрытия страницы.',
        )
      const rows = await Promise.all([
        history(0, undefined, 1),
        history(1, undefined, 1),
      ])
      return rows
        .flat()
        .map((m) => ({ ...m, peer: m.dest }))
        .sort((a, b) => b.created - a.created)
    }
    if (url.startsWith('chat/')) {
      const [id, before] = url.slice(5).split('?before=')
      return history(Number(id), before ? Number(before) : undefined)
    }
    if (url === 'send') return save(data)
    throw Error('Эта функция доступна в серверной версии Giftgram')
  }
  return { api, code, balance }
})()
