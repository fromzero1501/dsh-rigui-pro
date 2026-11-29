// 面板（LifeApp）与悬浮窗共用的落盘层。
// 两棵 React 树各自整份覆盖写 localStorage 会互相吞掉对方刚写的东西，
// 所以这里的规矩是：改一律「读最新 → 改 → 写 → 广播」，写方自带标记，收到自己写的广播就忽略。
export const KEY = 'dsh-rigui:v1'
const HUD_KEY = 'dsh-rigui:hud'
const EVT = 'rigui-db-changed'

export function read() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY))
    if (v && Array.isArray(v.records)) return v
  } catch (e) {}
  return null
}

function write(next, who) {
  const v = { ...next, savedAt: Date.now(), __w: who }
  try { localStorage.setItem(KEY, JSON.stringify(v)) } catch (e) {}
  try { window.dispatchEvent(new CustomEvent(EVT, { detail: v })) } catch (e) {}
  return v
}

// 在最新落盘数据上改一笔，绝不拿旧内存整份覆盖
export function mutate(fn, who = 'hud') {
  const cur = read() || { records: [] }
  const next = fn({ ...cur, records: (cur.records || []).slice() }) || cur
  return write({ ...next, records: Array.isArray(next.records) ? next.records : [] }, who)
}

// 面板整份写盘时走这里：把悬浮窗在面板之外新加的记录并回来。
// baseAt 之后才出现的「落盘里有、本地没有」的记录＝别人刚加的；更早的视为面板自己删掉的，不复活。
let baseAt = 0
export function save(local) {
  const cur = read()
  let out = local
  if (cur && Array.isArray(cur.records) && cur.records.length) {
    const have = new Set((local.records || []).map((r) => r.id))
    const extra = cur.records.filter((r) => !have.has(r.id) && (r.t || 0) > baseAt)
    if (extra.length) out = { ...local, records: (local.records || []).concat(extra) }
  }
  const v = write(out, 'panel')
  baseAt = Date.now()
  return v
}

export function resetBaseline() { baseAt = Date.now() }

export function subscribe(cb) {
  const h = (e) => cb(e && e.detail ? e.detail : read())
  window.addEventListener(EVT, h)
  window.addEventListener('storage', h)
  return () => { window.removeEventListener(EVT, h); window.removeEventListener('storage', h) }
}

export function readHud() {
  try {
    const v = JSON.parse(localStorage.getItem(HUD_KEY))
    if (v && typeof v === 'object') return v
  } catch (e) {}
  return null
}

export function saveHud(v) {
  try { localStorage.setItem(HUD_KEY, JSON.stringify(v)) } catch (e) {}
}
