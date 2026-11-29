import React, { useCallback, useEffect, useRef, useState } from 'react'
import { read, mutate, subscribe, readHud, saveHud } from './db.js'
import DialIcon from './icon.jsx'

// 帧级悬浮窗：挂在 shell.overlay 上，切到哪个面板都在。
// 它只管两件事——把要做的事记下来、把到点的提醒确认掉。
const CSS = `
.hu-wrap{position:fixed;z-index:80;pointer-events:auto;width:42px;height:42px;font:12px/1.5 -apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;color:#1F2328}
.hu-orb{position:relative;width:42px;height:42px;border-radius:50%;border:1px solid rgba(31,35,40,.08);background:rgba(255,255,255,.96);box-shadow:0 6px 18px rgba(31,35,40,.16),0 1px 3px rgba(31,35,40,.10);cursor:grab;display:flex;align-items:center;justify-content:center;padding:0;color:#4C5561;backdrop-filter:blur(8px);transition:transform .16s ease,box-shadow .16s ease,color .16s ease}
.hu-orb:hover{transform:scale(1.06);box-shadow:0 8px 22px rgba(31,35,40,.22)}
.hu-orb:active{cursor:grabbing}
.hu-orb.muted{color:#AFB7C2}
.hu-orb.alert{background:linear-gradient(160deg,#E2604C,#C7472E);border-color:transparent;color:#fff;box-shadow:0 6px 20px rgba(226,96,76,.42);animation:hub 1.8s ease-in-out infinite}
@keyframes hub{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
.hu-panel{position:absolute;width:272px;max-height:min(58vh,420px);display:flex;flex-direction:column;border-radius:14px;background:rgba(255,255,255,.96);box-shadow:0 14px 40px rgba(31,35,40,.16),0 2px 6px rgba(31,35,40,.08);border:1px solid rgba(31,35,40,.07);overflow:hidden;backdrop-filter:blur(10px)}
.hu-hd{display:flex;align-items:center;gap:6px;height:34px;padding:0 8px 0 10px;cursor:grab;border-bottom:1px solid rgba(31,35,40,.06);background:linear-gradient(180deg,rgba(255,255,255,.92),rgba(247,248,250,.92));user-select:none}
.hu-hd:active{cursor:grabbing}
.hu-hd .t{font-weight:600}
.hu-hd .n{margin-left:auto;color:#9AA1AA;font-size:11px;font-variant-numeric:tabular-nums}
.hu-x{width:20px;height:20px;border:0;background:transparent;color:#9AA1AA;font-size:14px;line-height:1;border-radius:6px;cursor:pointer;padding:0}
.hu-x:hover{background:rgba(31,35,40,.06);color:#1F2328}
.hu-add{display:flex;gap:6px;padding:8px 10px;border-bottom:1px solid rgba(31,35,40,.06)}
.hu-add input{flex:1;min-width:0;height:26px;padding:0 8px;border:1px solid rgba(31,35,40,.12);border-radius:7px;font:inherit;color:inherit;outline:none;background:#fff}
.hu-add input:focus{border-color:#3B82C4}
.hu-add input.tm{flex:0 0 54px;width:54px;text-align:center;font-variant-numeric:tabular-nums}
.hu-add input.tm::placeholder{color:#C6CDD6}
.hu-add button{height:26px;padding:0 10px;border-radius:7px;border:0;background:#3B82C4;color:#fff;font:inherit;cursor:pointer}
.hu-add button:hover{background:#3070AC}
.hu-body{overflow-y:auto;padding:4px 4px 8px;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:rgba(31,35,40,.20) transparent}
.hu-body::-webkit-scrollbar{width:6px}
.hu-body::-webkit-scrollbar-thumb{background:rgba(31,35,40,.18);border-radius:3px}
.hu-body::-webkit-scrollbar-track{background:transparent}
.hu-sec{padding:7px 10px 3px;color:#9AA1AA;font-size:11px;letter-spacing:.02em}
.hu-row{display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:8px}
.hu-row:hover{background:rgba(59,130,196,.07)}
.hu-row .cb{width:15px;height:15px;flex:0 0 15px;border-radius:4px;border:1.5px solid #C6CDD6;background:#fff;cursor:pointer;padding:0}
.hu-row .cb:hover{border-color:#3B82C4;background:rgba(59,130,196,.10)}
.hu-row .tt{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hu-row .at{color:#9AA1AA;font-size:11px;font-variant-numeric:tabular-nums;flex:0 0 auto}
.hu-due{margin:2px 6px 6px;padding:7px 9px;border-radius:10px;background:rgba(226,96,76,.06);border:1px solid rgba(226,96,76,.14)}
.hu-due .t{font-weight:600;display:flex;align-items:center;gap:6px}
.hu-due .t i{width:7px;height:7px;border-radius:50%;background:#E2604C;flex:0 0 7px}
.hu-due .b{color:#6B7280;margin:3px 0 7px;word-break:break-word}
.hu-due .a{display:flex;gap:6px;flex-wrap:wrap}
.hu-due .a button{height:24px;padding:0 9px;border-radius:7px;border:1px solid rgba(31,35,40,.12);background:#fff;font:inherit;color:inherit;cursor:pointer;white-space:nowrap;flex:0 0 auto}
.hu-due .a button:hover{border-color:#9AA1AA}
.hu-due .a button.main{background:#E2604C;border-color:#E2604C;color:#fff}
.hu-due .a button.main:hover{background:#D14E3B}
.hu-empty{padding:16px 10px;color:#9AA1AA;text-align:center}
.hu-err{padding:0 10px 8px;color:#E2604C;font-size:11px}
.hu-more{padding:4px 10px 2px;color:#9AA1AA;font-size:11px}
`

async function host(endpoint, payload) {
  const res = await fetch('api/rigui-pro', {
    method: 'POST', credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint, payload }),
  })
  if (!res.ok) throw new Error(res.status === 404 ? 'AI 接口还没加载，重启一次 DSH' : '接口出错 ' + res.status)
  const j = await res.json()
  if (!j.ok) throw new Error(j.error || '没给出结果')
  return j
}

const pad2 = (n) => String(n).padStart(2, '0')
const hm = (t) => { const d = new Date(t); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) }
const dayStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }

// 与面板里那条 effect 同一口径：把待办/日程的时间点交给主机，到点才提醒得到
function pushPlans(records) {
  const t = Date.now()
  const items = []
  for (const r of records || []) {
    if (r.type === 'todo' && !r.done && r.remindAt > t - 60000) items.push({ id: r.id, type: 'todo', title: r.title, at: r.remindAt })
    else if (r.type === 'event' && !r.done && r.t > t - 3600000 && r.t < t + 14 * 86400000) items.push({ id: r.id, type: 'event', title: r.title, at: r.t })
  }
  return host('routine', { action: 'plans', items })
}

function parseAt(text, base) {
  const m = /^(\d{1,2})[:：]?(\d{2})$/.exec(String(text || '').trim())
  if (!m) return 0
  const h = +m[1], mi = +m[2]
  if (h > 23 || mi > 59) return 0
  const d = new Date(base)
  d.setHours(h, mi, 0, 0)
  let t = d.getTime()
  if (t <= base) t += 86400000
  return t
}

// 未完成的待办：有提醒时间的按时间排在前，其余按记下的时间倒序
export function listFrom(v) {
  const t0 = dayStart(Date.now())
  const list = ((v && v.records) || []).filter((r) => r.type === 'todo' && !r.done)
  list.sort((a, b) => {
    const aa = a.remindAt && a.remindAt > t0 - 86400000 ? a.remindAt : 0
    const bb = b.remindAt && b.remindAt > t0 - 86400000 ? b.remindAt : 0
    if (aa && bb) return aa - bb
    if (aa) return -1
    if (bb) return 1
    return (b.t || 0) - (a.t || 0)
  })
  return list
}

export function HudView({ cfg, rows, due, draft, tm, err, hover, act, wrapRef }) {
  const hot = due.length
  const style = cfg.x == null ? { right: 18, bottom: 18 } : { left: cfg.x, top: cfg.y }
  // 面板挂在小球位置上：默认从小球左侧向上展开，靠边时自动翻到另一侧，免得跑出视口
  const vw = typeof window === 'undefined' ? 1280 : window.innerWidth
  const vh = typeof window === 'undefined' ? 800 : window.innerHeight
  const ax = cfg.x == null ? vw - 60 : cfg.x
  const ay = cfg.y == null ? vh - 60 : cfg.y
  const panelStyle = {
    ...(ax + 42 - 272 < 8 ? { left: 0 } : { right: 0 }),
    ...(ay < 430 ? { top: 0 } : { bottom: 0 }),
  }
  return (
    <>
      <style>{CSS}</style>
      <div
        className="hu-wrap"
        ref={wrapRef}
        style={style}
        onMouseEnter={() => act.setHover(true)}
        onMouseLeave={() => act.setHover(false)}
      >
        {cfg.open ? (
          <div className="hu-panel" style={panelStyle}>
            <div className="hu-hd" onPointerDown={act.drag} title="按住拖动">
              <span className="t">要办的事</span>
              <span className="n">{rows.length ? rows.length + ' 条' : '空'}{hot ? ' · 到点 ' + hot : ''}</span>
              <button type="button" className="hu-x" title="收起来" onClick={act.close}>×</button>
            </div>
            <div className="hu-add">
              <input
                value={draft}
                autoFocus
                placeholder="记一件事…"
                maxLength={60}
                onChange={(e) => act.setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') act.add() }}
              />
              <input
                className="tm"
                value={tm}
                placeholder="提醒"
                maxLength={5}
                onChange={(e) => act.setTm(e.target.value.replace(/[^\d:：]/g, '').slice(0, 5))}
                onKeyDown={(e) => { if (e.key === 'Enter') act.add() }}
                title="几点提醒，可留空"
              />
              <button type="button" onClick={act.add}>存</button>
            </div>
            <div className="hu-body">
              {due.length ? (
                <>
                  <div className="hu-sec">到点了</div>
                  {due.map((a) => (
                    <div className="hu-due" key={a.id}>
                      <div className="t"><i />{a.title || '提醒'}</div>
                      {a.body ? <div className="b">{a.body}</div> : null}
                      <div className="a">
                        <button type="button" className="main" onClick={() => act.onDone(a)}>做了</button>
                        <button type="button" onClick={() => act.onSnooze(a, 15)} title="15 分钟后再提醒我">15 分钟</button>
                        <button type="button" onClick={() => act.onSkip(a)}>不用了</button>
                      </div>
                    </div>
                  ))}
                </>
              ) : null}
              {rows.length ? (
                <>
                  <div className="hu-sec">待办</div>
                  {rows.slice(0, 14).map((r) => (
                    <div className="hu-row" key={r.id}>
                      <button type="button" className="cb" title="标记做完" onClick={() => act.onFinish(r)} />
                      <span className="tt" title={r.title}>{r.title}</span>
                      {r.remindAt ? <span className="at">{hm(r.remindAt)}</span> : null}
                    </div>
                  ))}
                  {rows.length > 14 ? <div className="hu-more">还有 {rows.length - 14} 条，去面板看</div> : null}
                </>
              ) : null}
              {!rows.length && !due.length ? <div className="hu-empty">今天没有待办</div> : null}
              {err ? <div className="hu-err">接口：{err}</div> : null}
            </div>
          </div>
        ) : (
          <button
            type="button"
            className={'hu-orb' + (hot ? ' alert' : !rows.length ? ' muted' : '')}
            onPointerDown={act.orb}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act.open() } }}
            title={hot ? hot + ' 条到点了，点开看' : rows.length ? rows.length + ' 条待办，点开记一条（拖得动）' : '记一件事（Ctrl+Shift+D）'}
          >
            <DialIcon size={21} />
          </button>
        )}
      </div>
    </>
  )
}

export default function Hud() {
  // 常态是一颗小球，点开才展开；提醒到了自己弹开
  const [cfg, setCfg] = useState(() => ({ open: false, x: null, y: null, park: false, ...(readHud() || {}) }))
  const [rows, setRows] = useState(() => listFrom(read()))
  const [due, setDue] = useState([])
  const [draft, setDraft] = useState('')
  const [tm, setTm] = useState('')
  const [err, setErr] = useState('')
  const [hover, setHover] = useState(false)
  const cfgRef = useRef(cfg)
  cfgRef.current = cfg
  const wrapRef = useRef(null)
  const seenDue = useRef(new Set())
  const firstPull = useRef(true)

  const patch = (p) => setCfg((c) => { const n = { ...c, ...(typeof p === 'function' ? p(c) : p) }; saveHud(n); return n })

  const reload = useCallback(() => setRows(listFrom(read())), [])

  const pull = useCallback(async () => {
    try {
      const j = await host('routine', { action: 'state' })
      const list = (j.result && j.result.due) || []
      const fresh = list.filter((a) => a && a.id && !seenDue.current.has(a.id))
      for (const a of list) if (a && a.id) seenDue.current.add(a.id)
      const open = firstPull.current ? list.length > 0 : fresh.length > 0
      firstPull.current = false
      setDue(list)
      setErr('')
      if (open) patch({ open: true, park: false })
    } catch (e) { setErr(String((e && e.message) || e)) }
  }, [])

  useEffect(() => {
    reload()
    pull()
    const off = subscribe((v) => { if (!v || v.__w !== 'hud') reload() })
    const iv = setInterval(pull, 30000)
    const onVis = () => { if (!document.hidden) { pull(); reload() } }
    document.addEventListener('visibilitychange', onVis)
    return () => { off(); clearInterval(iv); document.removeEventListener('visibilitychange', onVis) }
  }, [reload, pull])

  // 鼠标离开、并且输入框里没字，就缩回小球（打字打一半不跑）
  useEffect(() => {
    if (!cfg.open || hover || draft) return
    const t = setTimeout(() => patch({ open: false, park: false }), 2200)
    return () => clearTimeout(t)
  }, [hover, cfg.open, draft])

  // 点到浮窗外面也收起来
  useEffect(() => {
    if (!cfg.open) return
    const onDown = (e) => {
      const el = wrapRef.current
      if (el && !el.contains(e.target)) patch({ open: false, park: false })
    }
    document.addEventListener('mousedown', onDown, true)
    return () => document.removeEventListener('mousedown', onDown, true)
  }, [cfg.open])

  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        e.preventDefault()
        patch((c) => ({ open: !c.open, park: false }))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const startDrag = (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    const box = wrapRef.current ? wrapRef.current.getBoundingClientRect() : { left: 0, top: 0 }
    const off = { x: e.clientX - box.left, y: e.clientY - box.top }
    const move = (ev) => {
      const x = Math.max(4, Math.min(window.innerWidth - 50, ev.clientX - off.x))
      const y = Math.max(4, Math.min(window.innerHeight - 50, ev.clientY - off.y))
      setCfg((c) => ({ ...c, x, y }))
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      saveHud(cfgRef.current)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  // 小球：拖着走就挪位置，没挪动就当作点开
  const orbDown = (e) => {
    if (e.button !== 0) return
    e.preventDefault()
    const box = wrapRef.current ? wrapRef.current.getBoundingClientRect() : { left: 0, top: 0 }
    const off = { x: e.clientX - box.left, y: e.clientY - box.top }
    const sx = e.clientX, sy = e.clientY
    let moved = false
    const move = (ev) => {
      if (!moved && Math.abs(ev.clientX - sx) < 4 && Math.abs(ev.clientY - sy) < 4) return
      moved = true
      const x = Math.max(4, Math.min(window.innerWidth - 50, ev.clientX - off.x))
      const y = Math.max(4, Math.min(window.innerHeight - 50, ev.clientY - off.y))
      setCfg((c) => ({ ...c, x, y }))
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      if (moved) saveHud(cfgRef.current)
      else patch({ open: true, park: false })
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const add = () => {
    const title = draft.replace(/\s+/g, ' ').trim().slice(0, 60)
    if (!title) return
    const t = Date.now()
    const remindAt = parseAt(tm, t)
    const rec = { id: 'h' + t.toString(36) + Math.random().toString(36).slice(2, 6), type: 'todo', t, title, done: false, ...(remindAt ? { remindAt } : {}) }
    const v = mutate((cur) => ({ ...cur, records: (cur.records || []).concat([rec]) }))
    setDraft('')
    setTm('')
    reload()
    if (remindAt) pushPlans(v.records).catch((e) => setErr(String((e && e.message) || e)))
  }

  const onFinish = (r) => {
    const v = mutate((cur) => ({ ...cur, records: (cur.records || []).map((x) => (x.id === r.id ? { ...x, done: true, doneAt: Date.now() } : x)) }))
    reload()
    if (r.remindAt) pushPlans(v.records).catch((e) => setErr(String((e && e.message) || e)))
  }

  const markSrc = (a) => {
    if (!a.srcId) return
    mutate((cur) => ({ ...cur, records: (cur.records || []).map((x) => (x.id === a.srcId ? { ...x, done: true, doneAt: Date.now() } : x)) }))
    reload()
  }

  const drop = (a) => setDue((list) => list.filter((x) => x.id !== a.id))

  const onDone = (a) => {
    drop(a)
    if (a.srcId) { markSrc(a); host('routine', { action: 'ack', ids: [a.id] }).catch(() => {}) }
    else host('routine', { action: 'log', kind: a.kind || 'custom' }).then(() => host('routine', { action: 'ack', ids: [a.id] })).catch((e) => setErr(String((e && e.message) || e)))
  }
  const onSnooze = (a, m) => {
    drop(a)
    host('routine', { action: 'snooze', ids: [a.id], minutes: m }).catch((e) => setErr(String((e && e.message) || e)))
  }
  const onSkip = (a) => {
    drop(a)
    if (a.srcId) markSrc(a)
    host('routine', { action: 'ack', ids: [a.id] }).catch(() => {})
  }

  return (
    <HudView
      cfg={cfg} rows={rows} due={due} draft={draft} tm={tm} err={err} hover={hover} wrapRef={wrapRef}
      act={{
        setDraft, setTm, setHover, drag: startDrag, orb: orbDown, add, onFinish, onDone, onSnooze, onSkip,
        close: () => patch({ open: false, park: false }),
        open: () => patch({ open: true, park: false }),
      }}
    />
  )
}
