import React from 'react'
import LifeApp from './App.jsx'
import Hud from './hud.jsx'
import DialIcon from './icon.jsx'

const PANEL = 'rigui-pro'

function LifePanel() {
  return (
    <div className="lf-host" style={{ flex: 'auto', width: '100%', minWidth: 0, height: '100%', minHeight: 0, overflowX: 'hidden', overflowY: 'auto', overscrollBehavior: 'contain', background: '#E8EAE5' }}>
      <LifeApp />
    </div>
  )
}

export const isPlugin = true
export const inject = ['slots']
export function apply(ctx) {
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: PANEL, order: 5, label: () => '日晷 Pro' }, DialIcon))
  ctx.slots.inject('main', () =>
    ctx.slots.register({ name: 'main', key: PANEL }, LifePanel))
  // 帧级浮层：切到哪个面板都在，悬浮窗不跟面板一起卸载
  ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register({ name: 'shell.overlay', id: 'rigui-pro-hud', order: 900, label: () => '日晷待办' }, Hud))
}
