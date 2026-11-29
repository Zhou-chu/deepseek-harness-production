/**
 * @linxin666/dsh-witness — 浏览器半（Client plugin）。
 *
 * 手写的 ModuleLoader 包装模块（与全家桶构建产物同形状）：
 *   window.__ModuleLoader__.load({ id, factory(require) → { inject, apply } })
 *
 * 组成：
 *   §1 样式（注入 <style>，类名 wit- 前缀防冲突）
 *   §2 Host API 传输层（fetch + EventSource）
 *   §3 控制器（状态存储 / 会话定位 / 模型选择 / 命令与提问发送）
 *   §4 入口按钮（自适应：新壳层右栏按可见文字克隆兄弟结构；老壳层回退左栏）
 *   §5 面板视图（React：消息流 / 流式气泡 / 状态条 / 斜杠提示 / 右下角模型选择）
 *   §6 apply 装配
 *
 * 关键设计（吸取首版教训）：
 *   - 面板是 body 直挂的 fixed 停靠层，不依赖任何壳层内部容器 —— 任何壳层都不会空白。
 *   - 渲染失败可见化：出错时面板内直接显示错误卡，不再无声变背景。
 *   - 失败策略与全家桶一致：挂载失败只降级 witness 自身，绝不让 GUI 启动失败。
 */
window.__ModuleLoader__.load({
  id: '@linxin666/dsh-witness',
  factory: (require) => {
    const module = { exports: {} }
    const exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' })

    const React = require('react')
    const ReactDOMClient = require('react-dom/client')

    // ══════════════════════════════════ §0 内置 Markdown 渲染器（零依赖）

    // 不再依赖宿主内部模块（两次尝试证明注册表 id 对插件不可靠）。
    // 自带解析器：块级结构 → 行内 span 描述 → React 元素；全程不碰 innerHTML。

    // ════ MD-BEGIN（纯函数区，可被 Node 抽取测试） ════

    /** 块级解析：把 markdown 文本切成结构化块描述。 */
    function mdBlocks(text) {
      const lines = String(text ?? '').split('\n')
      /** @type {any[]} */
      const blocks = []
      let para = []
      const flushPara = () => {
        if (para.length > 0) {
          blocks.push({ type: 'p', text: para.join('\n') })
          para = []
        }
      }
      let i = 0
      while (i < lines.length) {
        const line = lines[i]
        // 围栏代码块 ``` / ~~~
        const fence = /^\s*(```|~~~)\s*([\w+#.-]*)\s*$/.exec(line)
        if (fence !== null) {
          flushPara()
          const close = new RegExp(`^\\s*${fence[1]}\\s*$`)
          const body = []
          i += 1
          while (i < lines.length && close.test(lines[i]) === false) {
            body.push(lines[i])
            i += 1
          }
          i += 1 // 跳过收尾围栏（或越界=未闭合，也接受）
          blocks.push({ type: 'code', lang: fence[2] ?? '', text: body.join('\n') })
          continue
        }
        // 标题 #
        const heading = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line)
        if (heading !== null) {
          flushPara()
          blocks.push({ type: 'h', level: heading[1].length, text: heading[2] })
          i += 1
          continue
        }
        // 水平线
        if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) {
          flushPara()
          blocks.push({ type: 'hr' })
          i += 1
          continue
        }
        // 引用块 >
        if (/^\s*>\s?/.test(line)) {
          flushPara()
          const quote = []
          while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
            quote.push(lines[i].replace(/^\s*>\s?/, ''))
            i += 1
          }
          blocks.push({ type: 'quote', text: quote.join('\n') })
          continue
        }
        // 表格：当前行含 | 且下一行是分隔行
        if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/.test(lines[i + 1])) {
          flushPara()
          const splitRow = (raw) => raw.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim())
          const header = splitRow(line)
          i += 2
          /** @type {string[][]} */
          const rows = []
          while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
            rows.push(splitRow(lines[i]))
            i += 1
          }
          blocks.push({ type: 'table', header, rows })
          continue
        }
        // 列表（无序/有序，支持两层缩进）
        const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line)
        if (item !== null) {
          flushPara()
          /** @type {any[]} */
          const items = []
          while (i < lines.length) {
            const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i])
            if (m === null) {
              // 续行：缩进跟随则并入上一条
              if (/^\s{2,}\S/.test(lines[i]) && items.length > 0) {
                items[items.length - 1].text += `\n${lines[i].trim()}`
                i += 1
                continue
              }
              break
            }
            items.push({ indent: m[1].length, ordered: /\d/.test(m[2][0]), text: m[3] })
            i += 1
          }
          blocks.push({ type: 'list', items })
          continue
        }
        // 空行 → 结束段落
        if (line.trim() === '') {
          flushPara()
          i += 1
          continue
        }
        para.push(line)
        i += 1
      }
      flushPara()
      return blocks
    }

    /** 行内解析：把一行/一段文本拆成带样式的 span 描述（不嵌套，够用且可预期）。 */
    function mdInlineSpans(text) {
      const pattern = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(__[^_\n]+__)|(\*[^*\n]+\*)|(~~[^~\n]+~~)|(\[[^\]\n]+\]\([^)\s]+\))|(https?:\/\/[^\s<>()]+)|(_[^_\n]+_)/g
      /** @type {Array<{ t: string, v: string, href?: string }>} */
      const spans = []
      let last = 0
      for (const match of String(text ?? '').matchAll(pattern)) {
        const start = match.index ?? 0
        if (start > last) spans.push({ t: 'text', v: text.slice(last, start) })
        const raw = match[0]
        if (raw.startsWith('`')) spans.push({ t: 'code', v: raw.slice(1, -1) })
        else if (raw.startsWith('**') || raw.startsWith('__')) spans.push({ t: 'bold', v: raw.slice(2, -2) })
        else if (raw.startsWith('~~')) spans.push({ t: 'strike', v: raw.slice(2, -2) })
        else if (raw.startsWith('[')) {
          const linkMatch = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(raw)
          if (linkMatch !== null) spans.push({ t: 'link', v: linkMatch[1], href: linkMatch[2] })
          else spans.push({ t: 'text', v: raw })
        } else if (raw.startsWith('http')) spans.push({ t: 'link', v: raw, href: raw })
        else spans.push({ t: 'italic', v: raw.slice(1, -1) })
        last = start + raw.length
      }
      if (last < text.length) spans.push({ t: 'text', v: text.slice(last) })
      return spans
    }

    // ════ MD-END ════

    /** 块描述 → React 元素（h 注入便于测试桩替换）。 */
    function renderMarkdown(text, h, keyPrefix = 'md') {
      const inline = (raw, keyBase) => mdInlineSpans(raw).map((span, idx) => {
        const key = `${keyBase}-${idx}`
        switch (span.t) {
          case 'code': return h('code', { key, className: 'wit-md-code' }, span.v)
          case 'bold': return h('strong', { key }, span.v)
          case 'italic': return h('em', { key }, span.v)
          case 'strike': return h('del', { key }, span.v)
          case 'link':
            return h('a', { key, className: 'wit-md-link', href: span.href, target: '_blank', rel: 'noreferrer' }, span.v)
          default: return span.v
        }
      })
      /** @type {any[]} */
      const out = []
      const blocks = mdBlocks(text)
      blocks.forEach((block, bIdx) => {
        const key = `${keyPrefix}-b${bIdx}`
        switch (block.type) {
          case 'h': {
            const level = Math.min(6, Math.max(1, block.level))
            out.push(h(`h${level}`, { key, className: `wit-md-h wit-md-h${level}` }, inline(block.text, key)))
            break
          }
          case 'p':
            out.push(h('div', { key, className: 'wit-md-p' }, inline(block.text, key)))
            break
          case 'code':
            out.push(h('div', { key, className: 'wit-md-preWrap' },
              block.lang !== '' ? h('div', { className: 'wit-md-lang' }, block.lang) : null,
              h('pre', { className: 'wit-md-pre' }, h('code', {}, block.text)),
            ))
            break
          case 'quote':
            out.push(h('blockquote', { key, className: 'wit-md-quote' }, inline(block.text, key)))
            break
          case 'hr':
            out.push(h('hr', { key, className: 'wit-md-hr' }))
            break
          case 'list':
            out.push(h('ul', { key, className: 'wit-md-ul' },
              block.items.map((li, liIdx) => h('li', {
                key: `${key}-${liIdx}`,
                className: li.ordered ? 'wit-md-oli' : undefined,
                style: li.indent >= 2 ? { marginLeft: '14px' } : undefined,
              }, inline(li.text, `${key}-${liIdx}`))),
            ))
            break
          case 'table':
            out.push(h('div', { key, className: 'wit-md-tablewrap' },
              h('table', { className: 'wit-md-table' },
                h('thead', {}, h('tr', {}, block.header.map((cell, cIdx) => h('th', { key: `${key}h${cIdx}` }, inline(cell, `${key}h${cIdx}`))))),
                h('tbody', {}, block.rows.map((row, rIdx) => h('tr', { key: `${key}r${rIdx}` },
                  row.map((cell, cIdx) => h('td', { key: `${key}r${rIdx}c${cIdx}` }, inline(cell, `${key}r${rIdx}c${cIdx}`))))),
                ),
              ),
            ))
            break
          default:
            break
        }
      })
      if (out.length === 0) return String(text ?? '')
      return h('div', { className: 'wit-md-root' }, out)
    }

    // ══════════════════════════════════════════════════════ §1 样式

    /** 面板全部样式。颜色一律走宿主主题变量，自动适配明暗皮肤。 */
    const CSS = [
      // —— 右侧停靠面板：body 直挂 fixed 层，打开与否只由自身类控制。
      '[data-dsh-witness-view]{position:fixed;top:0;right:0;bottom:0;width:min(520px,94vw);z-index:9999;display:none;',
      'background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);border-left:1px solid var(--dsw-alias-border-l2);',
      'box-shadow:-12px 0 32px rgba(0,0,0,.18);font-family:var(--dsw-font-family,inherit)}',
      '[data-dsh-witness-view][data-open]{display:flex}',

      // —— 面板骨架
      '.wit-panel{flex:1;min-width:0;min-height:0;flex-direction:column;gap:8px;padding:14px 16px 12px;display:flex}',
      '.wit-header{flex:none;align-items:center;gap:10px;display:flex}',
      '.wit-title{color:var(--dsw-alias-label-primary);white-space:nowrap;flex:1;margin:0;font-size:16px;font-weight:700}',
      '.wit-subtitle{color:var(--dsw-alias-label-tertiary);font-size:11.5px;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.wit-iconButton{width:26px;height:26px;color:var(--dsw-alias-label-secondary);cursor:pointer;background:0 0;border:none;border-radius:6px;justify-content:center;align-items:center;padding:0;font-size:13px;display:inline-flex}',
      '.wit-iconButton:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}',
      '@keyframes wit-spin{to{transform:rotate(360deg)}}',
      '.wit-iconButton[data-spin]{animation:wit-spin .7s linear infinite;pointer-events:none}',
      '.wit-refreshNote{font-size:10.5px;color:var(--dsw-alias-label-tertiary);margin-right:4px;white-space:nowrap}',
      '.wit-refreshNote[data-ok]{color:#2e9e5b}',

      '.wit-status{border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);flex-wrap:wrap;gap:4px 14px;border-radius:8px;padding:6px 10px;font-size:11.5px;display:flex}',
      '.wit-status b{color:var(--dsw-alias-label-primary);font-weight:600}',
      '.wit-statsRow{color:var(--dsw-alias-label-secondary);font-size:11px;padding:2px 2px 0;font-variant-numeric:tabular-nums;letter-spacing:.1px}',
      '.wit-elapsed{color:var(--dsw-alias-label-primary);font-weight:600;font-size:11.5px;font-variant-numeric:tabular-nums;letter-spacing:.3px}',
      '.wit-elapsed[data-stale]{color:#d97706}',
      '.wit-reason{margin:0 0 6px}',
      '.wit-reasonToggle{cursor:pointer;background:0 0;border:none;padding:0;color:var(--dsw-alias-label-tertiary);font-size:11px;display:inline-flex;align-items:center;gap:2px}',
      '.wit-reasonToggle:hover{color:var(--dsw-alias-label-secondary)}',
      '.wit-reasonBody{margin-top:4px;color:var(--dsw-alias-label-tertiary);font-size:11.5px;line-height:1.55;white-space:pre-wrap;word-break:break-word;border-left:2px solid var(--dsw-alias-border-l1);padding:2px 0 2px 8px;max-height:260px;overflow-y:auto}',
      // —— Markdown 正文（内置渲染器；窄面板适配 + 主题变量配色）
      '.wit-md-root{display:flex;flex-direction:column;gap:4px}',
      '.wit-md-p{white-space:pre-wrap;word-break:break-word;line-height:1.6}',
      '.wit-md-h{margin:6px 0 2px;font-weight:700;line-height:1.35}',
      '.wit-md-h1{font-size:14.5px}.wit-md-h2{font-size:13.5px}.wit-md-h3{font-size:12.5px}',
      '.wit-md-h4,.wit-md-h5,.wit-md-h6{font-size:12px}',
      '.wit-md-code{background:var(--dsw-alias-bg-inset,rgba(127,127,127,.15));border-radius:4px;padding:1px 4px;font-family:var(--dsw-font-mono,monospace);font-size:11px}',
      '.wit-md-preWrap{position:relative;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;overflow:hidden;background:var(--dsw-alias-bg-inset,rgba(127,127,127,.08))}',
      '.wit-md-lang{color:var(--dsw-alias-label-tertiary);font-size:10px;padding:3px 8px 0;text-transform:lowercase}',
      '.wit-md-pre{margin:0;padding:8px 10px;overflow-x:auto;font-size:11px;line-height:1.5;font-family:var(--dsw-font-mono,monospace)}',
      '.wit-md-quote{margin:0;border-left:3px solid var(--dsw-alias-border-l1);padding:2px 0 2px 8px;color:var(--dsw-alias-label-secondary)}',
      '.wit-md-hr{border:none;border-top:1px dashed var(--dsw-alias-border-l1);margin:6px 0}',
      '.wit-md-ul{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:2px}',
      '.wit-md-ul li{line-height:1.55;word-break:break-word}',
      '.wit-md-oli{list-style:decimal}',
      '.wit-md-link{color:var(--dsw-alias-accent,#4c8dff);text-decoration:none;word-break:break-all}',
      '.wit-md-link:hover{text-decoration:underline}',
      '.wit-md-tablewrap{overflow-x:auto}',
      '.wit-md-table{border-collapse:collapse;font-size:11px;width:max-content;max-width:100%}',
      '.wit-md-table th,.wit-md-table td{border:1px solid var(--dsw-alias-border-l1);padding:3px 8px;text-align:left;vertical-align:top}',
      '.wit-md-table th{background:var(--dsw-alias-bg-inset,rgba(127,127,127,.1));font-weight:600}',
      // —— 用户消息下方 动作行（复制/编辑）+ 编辑横幅
      '.wit-userWrap{display:flex;flex-direction:column;align-items:flex-end}',
      '.wit-msgActions{display:flex;gap:10px;justify-content:flex-end;opacity:.5;transition:opacity .12s;padding-right:2px}',
      '.wit-userWrap:hover .wit-msgActions,.wit-msgActions:focus-within{opacity:1}',
      '.wit-actionBtn{cursor:pointer;background:none;border:none;padding:0;color:var(--dsw-alias-label-tertiary);font-size:10.5px;display:inline-flex;align-items:center;gap:3px}',
      '.wit-actionBtn:hover{color:var(--dsw-alias-accent,#4c8dff)}',
      '.wit-editBanner{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;padding:5px 8px;border:1px dashed var(--dsw-alias-accent,#4c8dff);border-radius:6px;color:var(--dsw-alias-label-secondary);font-size:11px}',
      '.wit-metrics{margin-top:5px;color:var(--dsw-alias-label-tertiary);font-size:10.5px;font-variant-numeric:tabular-nums;border-top:1px dashed var(--dsw-alias-border-l1);padding-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.wit-spinner{border:2px solid var(--dsw-alias-state-business-primary);vertical-align:-1px;border-top-color:#0000;border-radius:50%;flex:none;width:11px;height:11px;animation:.8s linear infinite witSpin;display:inline-block}',
      '@keyframes witSpin{to{transform:rotate(360deg)}}',
      '.wit-activity{color:var(--dsw-alias-state-business-primary)}',

      '.wit-messages{flex-direction:column;flex:1;gap:10px;min-height:0;padding:4px 2px;display:flex;overflow-y:auto}',
      '.wit-bubble{max-width:86%;border-radius:12px;padding:8px 12px;font-size:13px;line-height:1.55;white-space:pre-wrap;word-break:break-word}',
      '.wit-bubble[data-role=user]{color:var(--dsw-alias-label-primary);background:var(--dsw-specific-input-major);margin-left:auto;border:1px solid var(--dsw-alias-border-l2)}',
      '.wit-bubble[data-role=witness]{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1)}',
      '.wit-bubble[data-kind=command]{color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}',
      '.wit-bubble[data-kind=error]{border-color:var(--dsw-alias-state-error-primary)}',
      '.wit-time{color:var(--dsw-alias-label-tertiary);font-size:10.5px;margin-bottom:3px}',
      '.wit-empty{text-align:center;color:var(--dsw-alias-label-tertiary);padding:36px 18px;font-size:12.5px;line-height:1.7}',

      // —— 输入区（含右下角模型选择）
      '.wit-composer{flex-direction:column;flex:none;gap:6px;display:flex;position:relative}',
      '.wit-hints{bottom:100%;left:0;margin-bottom:6px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);box-shadow:var(--dsw-shadow-lv2,var(--dsw-shadow-lv3));border-radius:10px;padding:4px;display:none;flex-direction:column;position:absolute;z-index:5}',
      '.wit-hints[data-open]{display:flex}',
      '.wit-hint{cursor:pointer;text-align:left;color:var(--dsw-alias-label-primary);background:0 0;border:none;border-radius:6px;padding:6px 10px;font-size:12.5px}',
      '.wit-hint:hover,.wit-hint[data-sel]{background:var(--dsw-alias-interactive-bg-hover)}',
      '.wit-hintDesc{color:var(--dsw-alias-label-tertiary);margin-left:8px}',
      '.wit-inputRow{align-items:flex-end;gap:8px;display:flex}',
      '.wit-input{color:var(--dsw-alias-label-primary);background:var(--dsw-specific-input-major);border:1px solid var(--dsw-alias-border-l2);resize:none;border-radius:10px;outline:none;padding:9px 11px;font-family:inherit;font-size:13px;line-height:1.45;flex:1;max-height:160px;min-height:40px}',
      '.wit-input:focus{border-color:var(--dsw-alias-state-business-primary)}',
      '.wit-input::placeholder{color:var(--dsw-alias-label-tertiary)}',
      '.wit-send{color:var(--dsw-alias-label-primary-foreground);background:var(--dsw-alias-button-info-fill);cursor:pointer;white-space:nowrap;border:none;border-radius:10px;padding:9px 16px;font-size:13px;font-weight:600}',
      '.wit-send:hover:not(:disabled){background:var(--dsw-alias-button-info-hover)}',
      '.wit-send:disabled{opacity:.5;cursor:default}',
      '.wit-stop{color:var(--dsw-alias-label-primary);border:1px solid var(--dsw-alias-border-l2);cursor:pointer;white-space:nowrap;background:0 0;border-radius:10px;padding:8px 14px;font-size:13px}',
      '.wit-footRow{justify-content:space-between;align-items:center;gap:8px;display:flex}',
      '.wit-footnote{color:var(--dsw-alias-label-tertiary);font-size:11px;text-align:left}',
      '.wit-modelPick{color:var(--dsw-alias-label-secondary);background:var(--dsw-specific-input-major);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;cursor:pointer;outline:none;padding:4px 6px;font-size:11.5px;max-width:46%;flex:none}',
      '.wit-modelPick:focus{border-color:var(--dsw-alias-state-business-primary)}',

      // —— 老壳层回退入口（左栏行样式）；新壳层克隆原生按钮类名，不用这些。
      '.wit-entry{width:100%;height:32px;color:var(--dsw-alias-label-secondary);cursor:pointer;white-space:nowrap;background:0 0;border:none;border-radius:8px;align-items:center;gap:8px;padding:0 12px;font-size:13px;display:flex}',
      '.wit-entry:hover{background:var(--dsw-specific-sidebar-nav-item-hover);color:var(--dsw-alias-label-primary)}',
      '.wit-entry[data-active]{background:var(--dsw-specific-sidebar-nav-item-active);color:var(--dsw-alias-label-primary);font-weight:600}',
      '[data-dsh-witness-entry] svg{flex:none}',

      // —— 错误可见化卡片
      '.wit-errorCard{border:1px solid var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border-radius:10px;padding:12px 14px;font-size:12.5px;line-height:1.6;white-space:pre-wrap;word-break:break-word}',
    ].join('\n')

    function injectStyles() {
      if (typeof document === 'undefined') return
      const tagId = '@linxin666/dsh-witness/styles'
      if (document.querySelector(`style[data-plugin-css="${tagId}"]`) !== null) return
      const tag = document.createElement('style')
      tag.dataset.plugin = '@linxin666/dsh-witness'
      tag.dataset.pluginCss = tagId
      tag.textContent = CSS
      document.head.appendChild(tag)
    }

    // ══════════════════════════════════════════════════ §2 Host API

    /** 斜杠命令元数据（与 Host protocol.js 的词表保持一致）。 */
    const COMMANDS = [
      { name: '/help', desc: '查看 witness 命令帮助' },
      { name: '/status', desc: '上下文预算 / 游标 / 落盘统计' },
      { name: '/compact', desc: '立即压缩活动窗口到滚动摘要' },
      { name: '/clear', desc: '清空 witness 对话与记忆' },
    ]

    /**
     * Host API 客户端：纯 fetch/SSE，同源直连。
     */
    class WitnessApi {
      /** @returns {Promise<any>} GET state 的响应体。 */
      async state(sessionId) {
        const url = `/api/dsh-witness/state${sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : ''}`
        return readJson(await fetch(url, { cache: 'no-store' }))
      }

      /**
       * 发送提问或命令。
       * @param {{ sessionId?: string, cwd?: string, text: string, model?: { provider: string, model: string } }} payload
       */
      async ask(payload) {
        return readJson(await fetch('/api/dsh-witness/ask', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload),
        }))
      }

      /** 取消当前会话的进行中任务。 */
      async cancel(sessionId) {
        return readJson(await fetch('/api/dsh-witness/cancel', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId }),
        }))
      }

      /** 模型目录（复用通用 llm 配置）。 */
      async models() {
        return readJson(await fetch('/api/dsh-witness/models', { cache: 'no-store' }))
      }

      /** 编辑重发第一步：从指定消息起截断 witness 对话（含自身）。 */
      async editFrom(sessionId, messageId) {
        return readJson(await fetch('/api/dsh-witness/edit-from', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId, messageId }),
        }))
      }
    }

    /** 解析 fetch 响应为 JSON；非 2xx 抛出带服务端消息的错误。 */
    async function readJson(response) {
      const body = await response.json().catch(() => ({}))
      if (!response.ok || body.ok === false) {
        const error = new Error(body.error ?? `witness request failed (${response.status})`)
        error.code = body.code
        throw error
      }
      return body
    }

    // ══════════════════════════════════════════════ §3 控制器

    /** localStorage 键（面板模型选择的持久化）。 */
    const MODEL_PREF_KEY = 'dsh-witness/model-pref'

    /** 读取持久化的模型偏好；损坏则回退 auto。 */
    function loadModelPref() {
      try {
        const raw = window.localStorage.getItem(MODEL_PREF_KEY)
        if (!raw || raw === 'auto') return undefined
        const parsed = JSON.parse(raw)
        if (parsed?.provider && parsed?.model) return { provider: String(parsed.provider), model: String(parsed.model) }
      } catch { /* 忽略 */ }
      return undefined
    }

    /** 面板初始状态形状。 */
    function initialUiState() {
      return {
        open: false,
        target: undefined, // { sessionId, title?, cwd? } 当前观察目标
        chat: [],          // [{id, role, text, time, kind}]
        streaming: undefined, // { jobId, text }
        activity: undefined,
        statusText: undefined,
        busy: false,
        catalog: undefined, // { providers:[{name,models[]}], default:{provider,model}|null }
        catalogError: undefined,
        stats: undefined,   // { jobs, inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens, reasoningTokens, totalMs }
        streamingReasoning: undefined, // { jobId, text } 流式思考直播
        editing: undefined, // { id, text } 正在编辑的用户消息（重发将截断其后对话）
      }
    }

    /**
     * 面板控制器：React 之外的普通状态机，通过订阅通知视图重渲。
     */
    class WitnessController {
      constructor(api) {
        this.api = api
        this.state = initialUiState()
        this.modelPref = loadModelPref() // undefined = 跟随全局默认
        /** @type {Set<() => void>} */
        this.listeners = new Set()
        /** @type {EventSource | undefined} */
        this.events = undefined
        /** 原生停靠标签模式：面板常驻可见，数据链路由 embedded 驱动而非浮层 open。 */
        this.embedded = false
      }

      subscribe(listener) {
        this.listeners.add(listener)
        return () => { this.listeners.delete(listener) }
      }

      notify() {
        for (const listener of [...this.listeners]) {
          try { listener() } catch { /* 单个监听者异常不扩散 */ }
        }
      }

      patch(partial) {
        this.state = { ...this.state, ...partial }
        this.notify()
      }

      /** 打开浮层面板：置 open 并激活数据链路。 */
      async open() {
        this.patch({ open: true })
        this.activate()
      }

      /**
       * 原生停靠标签模式开关：面板常驻可见时，一切"打开才做"的数据行为
       * （SSE 订阅 / 模型目录 / 历史刷新）由 embedded 驱动，与浮层 open 解耦。
       */
      setEmbedded(on) {
        const next = Boolean(on)
        if (this.embedded === next) return
        this.embedded = next
        if (next) this.activate()
        else this.releaseIdleStream()
      }

      releaseIdleStream() {
        if (this.embedded || this.state.open || this.state.busy) return
        this.events?.close()
        this.events = undefined
      }

      /** 激活数据链路（浮层 open 与原生 embedded 共用的入口）。 */
      activate() {
        this.ensureStream()
        void this.refresh()
        void this.ensureCatalog()
      }

      /** 活动任务继续接收事件，空闲时释放连接。 */
      close() {
        this.patch({ open: false })
        this.releaseIdleStream()
      }

      toggle() {
        if (this.state.open) this.close()
        else void this.open()
      }

      /**
       * 设置模型偏好（undefined = 跟随全局默认），并持久化。
       * @param {{ provider: string, model: string } | undefined} pref
       */
      setModelPref(pref) {
        this.modelPref = pref
        try {
          if (pref === undefined) window.localStorage.removeItem(MODEL_PREF_KEY)
          else window.localStorage.setItem(MODEL_PREF_KEY, JSON.stringify(pref))
        } catch { /* 存储不可用时仅内存生效 */ }
        this.notify()
      }

      /** 进入编辑模式：把原消息文本填回输入框，发送时截断其后对话并重发。 */
      beginEdit(message) {
        if (this.state.busy) return
        this.patch({ editing: { id: String(message.id ?? ''), text: String(message.text ?? '') } })
      }

      cancelEdit() {
        this.patch({ editing: undefined })
      }

      /**
       * 编辑重发：先让宿主从该消息起截断（含自身），本地同步截断，
       * 再走普通 send 路径提交新文本。
       * @param {string} text 编辑后的新文本
       */
      async resendEdited(text) {
        const editing = this.state.editing
        const target = this.state.target
        if (editing === undefined || target?.sessionId === undefined) return
        /** 失败反馈：聊天气泡内醒目呈现（底部小字容易被忽略），且绝不静默。 */
        const failLoudly = (reason) => {
          this.appendMessage({
            id: `editfail-${Date.now()}`,
            role: 'witness',
            kind: 'error',
            text: `编辑发送失败：${reason}（对话未被截断，消息未发出）`,
            time: Date.now(),
          })
          this.patch({ statusText: `编辑失败：${reason}`, editing: undefined })
        }
        try {
          const result = await this.api.editFrom(target.sessionId, editing.id)
          if (result?.ok !== true) {
            failLoudly(result?.error ?? '未知错误')
            return
          }
          const index = this.state.chat.findIndex((message) => message.id === editing.id)
          if (index >= 0) this.patch({ chat: this.state.chat.slice(0, index) })
          this.patch({ editing: undefined })
          await this.send(text)
        } catch (error) {
          failLoudly(error instanceof Error ? error.message : String(error))
        }
      }

      /** 拉取模型目录（60s 内复用缓存）。 */
      async ensureCatalog() {
        const cached = this.state.catalog
        if (cached !== undefined && Date.now() - (cached.fetchedAt ?? 0) < 60_000) return
        try {
          const body = await this.api.models()
          this.patch({ catalog: { providers: body.providers ?? [], default: body.default ?? null, fetchedAt: Date.now() }, catalogError: undefined })
        } catch (error) {
          this.patch({ catalogError: error instanceof Error ? error.message : String(error) })
        }
      }

      /** 目标会话由 apply 层根据主界面选中态持续喂入。 */
      setTarget(target) {
        const previousId = this.state.target?.sessionId
        this.patch({ target })
        if (target?.sessionId && target.sessionId !== previousId) {
          // 切换目标会话：换一份本地视图并重新拉取该会话的 witness 状态。
          const wasActive = this.state.open || this.embedded
          const catalog = this.state.catalog
          const catalogError = this.state.catalogError
          this.patch({ ...initialUiState() })
          this.patch({ target, catalog, catalogError })
          if (wasActive) void this.refresh()
        }
      }

      /** 拉取目标会话的 witness 状态（含历史对话）。 */
      async refresh() {
        const sessionId = this.state.target?.sessionId
        if (!sessionId) {
          this.patch({ chat: [], statusText: undefined })
          return
        }
        try {
          const body = await this.api.state(sessionId)
          const s = body.state ?? {}
          this.patch({
            chat: Array.isArray(s.chat) ? s.chat : [],
            statusText: formatStatus(s),
            stats: s.stats ?? undefined,
          })
        } catch (error) {
          console.warn('[dsh-witness] refresh failed:', error)
        }
      }

      /** 建立 SSE 订阅（幂等）。 */
      ensureStream() {
        if (this.events !== undefined || typeof EventSource !== 'function') return
        const source = new EventSource('/api/dsh-witness/stream')
        source.onmessage = (message) => {
          let frame
          try { frame = JSON.parse(message.data) } catch { return }
          this.handleFrame(frame)
        }
        source.onerror = () => {
          // EventSource 自动重连；仅在彻底断开时清理引用以便重建。
          if (source.readyState === EventSource.CLOSED) {
            this.events = undefined
            setTimeout(() => { if (this.state.open || this.embedded) this.ensureStream() }, 3000)
          }
        }
        this.events = source
      }

      /**
       * 分发 SSE 帧（只处理属于当前目标会话的任务帧）。
       * @param {{ kind: string, jobId?: string, sessionId?: string, text?: string, label?: string, message?: any }} frame
       */
      handleFrame(frame) {
        const targetId = this.state.target?.sessionId
        if (frame.kind === 'hello') return
        if (frame.kind === 'job') {
          if (frame.sessionId !== targetId) return
          const running = frame.status === 'running' || frame.status === 'queued'
          this.patch({ busy: running })
          if (!running) this.patch({ activity: undefined, streaming: undefined, streamingReasoning: undefined })
          return
        }
        if (frame.jobId === undefined || frame.sessionId === undefined) return
        if (frame.sessionId !== targetId) return
        switch (frame.kind) {
          case 'delta': {
            const current = this.state.streaming
            if (current?.jobId === frame.jobId) {
              this.patch({ streaming: { jobId: frame.jobId, text: current.text + (frame.text ?? '') }, busy: true })
            } else {
              this.patch({ streaming: { jobId: frame.jobId, text: frame.text ?? '' }, busy: true })
            }
            break
          }
          case 'reasoning': {
            // 思考直播：增量追加；换 jobId 则重开一段。
            const current = this.state.streamingReasoning
            if (current?.jobId === frame.jobId) {
              this.patch({ streamingReasoning: { jobId: frame.jobId, text: current.text + (frame.text ?? '') }, busy: true })
            } else {
              this.patch({ streamingReasoning: { jobId: frame.jobId, text: frame.text ?? '' }, busy: true })
            }
            break
          }
          case 'activity':
            this.patch({ activity: frame.label ?? undefined, busy: true })
            break
          case 'done':
            this.appendMessage(frame.message)
            this.patch({ streaming: undefined, streamingReasoning: undefined, activity: undefined, busy: false })
            void this.refresh()
            this.releaseIdleStream()
            break
          case 'failed':
            this.patch({ activity: `失败：${frame.message ?? '未知错误'}`, streaming: undefined, streamingReasoning: undefined, busy: false })
            this.releaseIdleStream()
            break
          default:
            break
        }
      }

      /** 追加一条消息（含去重）。 */
      appendMessage(message) {
        if (!message?.id) return
        if (this.state.chat.some((existing) => existing.id === message.id)) return
        this.patch({ chat: [...this.state.chat, message] })
      }

      /**
       * 发送输入框内容（命令与问题同一入口）。
       * @param {string} text
       */
      async send(text) {
        const trimmed = String(text ?? '').trim()
        if (trimmed === '') return
        const target = this.state.target
        if (!target?.sessionId) {
          this.appendMessage({ id: `local-${Date.now()}`, role: 'witness', kind: 'error', text: '请先在主界面选择一个要观察的会话。', time: Date.now() })
          return
        }
        const optimistic = { id: `pending-${Date.now()}`, role: 'user', text: trimmed, time: Date.now() }
        this.appendMessage(optimistic)
        this.patch({ busy: true })
        try {
          const result = await this.api.ask({
            sessionId: target.sessionId,
            cwd: target.cwd,
            text: trimmed,
            ...(this.modelPref ? { model: this.modelPref } : {}),
          })
          if (result.kind === 'command') {
            // 命令回执直接入列（不走 SSE）。
            this.patch({ busy: false })
            if (result.message) this.appendMessage(result.message)
            void this.refresh()
          } else if (result.kind === 'job') {
            // 进度经 SSE 推送；这里无需额外处理。
          }
        } catch (error) {
          this.patch({ busy: false, activity: undefined })
          this.appendMessage({
            id: `err-${Date.now()}`,
            role: 'witness',
            kind: 'error',
            text: error instanceof Error ? error.message : String(error),
            time: Date.now(),
          })
        }
      }

      /** 取消进行中的回答。 */
      async cancelActive() {
        const target = this.state.target
        if (!target?.sessionId) return
        try {
          await this.api.cancel(target.sessionId)
        } catch (error) {
          console.warn('[dsh-witness] cancel failed:', error)
        }
      }
    }

    /** 状态摘要一行文本。 */
    function formatStatus(s) {
      if (!s || typeof s !== 'object') return undefined
      const parts = []
      parts.push(`游标 #${s.cursor ?? 0}`)
      parts.push(s.digest ? `摘要 ${s.entries ?? 0} 条外活动已归档` : '暂无摘要')
      parts.push(`落盘 ${s.spillCount ?? 0}`)
      parts.push(`对话 ${Array.isArray(s.chat) ? s.chat.length : 0}`)
      return parts.join('｜')
    }

    // ══════════════════════════════════════ §4 入口按钮（自适应注入）

    /** 停靠栏标签的精确文字集合（用于定位"终端/文件/浏览器…"那条 tab 条）。
     *  注意：绝不能包含左栏会出现的文字（如"任务看板"——那是任务看板插件插在左栏的条目）。 */
    const DOCK_TAB_LABELS = ['终端', '文件', '浏览器', '源代码管理', '任务管理']

    /** 左栏特征文字：子树里出现即判定为左栏，直接排除。 */
    const LEFT_RAIL_MARK = '新建会话'

    /** Witness 图标（眼睛，currentColor 自适应）。 */
    const ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>'
    const LABEL = 'Witness'
    const ROW_ATTR = 'data-dsh-witness-entry'

    /** 元素的用户可见标签（aria 优先，其次 title，再次文本）。 */
    function visibleLabel(el) {
      return (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || '').trim()
    }

    /**
     * 定位右侧停靠栏的标签条（结构化识别，v3）：
     *   ① 找到可见文字精确等于「任务管理」的 tab 元素；
     *   ② 从它向上（≤4 层）找第一个"同时容纳 文件/浏览器/源代码管理/终端 兄弟、
     *      或 ≥2 个带 tab 类名子元素"的容器 = 标签条；
     *   ③ 子树含「新建会话」的容器是左栏，无条件排除。
     * 找不到时退回：精确「终端」且兄弟 ≥3、且非左栏的条。
     * 返回 { strip: 标签条容器, sampleTab: 可克隆的参考标签 }。
     */
    function findDockStrip() {
      if (typeof document === 'undefined') return undefined
      const isLeftRail = (el) => (el.textContent ?? '').includes(LEFT_RAIL_MARK)

      // —— 快路径：已知停靠容器类。tabList = 打开态标签条；paneEmptyCards = 空状态选择卡。
      //    两者都是停靠面板在不同状态下的"工具清单"，优先选 tabList（形态更稳定）。
      const strips = document.querySelectorAll('[class*="tabList"], [class*="paneEmptyCards"]')
      /** @type {{ strip: Element, sampleTab: Element, isTabList: boolean } | undefined} */
      let best
      for (const strip of strips) {
        if (isLeftRail(strip)) continue
        const hit = Array.from(strip.children).find((c) => DOCK_TAB_LABELS.includes(visibleLabel(c)))
        if (hit === undefined) continue
        const isTabList = /tablist/i.test(String(strip.className))
        if (best === undefined || (isTabList && !best.isTabList)) {
          best = { strip, sampleTab: hit, isTabList }
        }
      }
      if (best !== undefined) return { strip: best.strip, sampleTab: best.sampleTab }

      // —— 主路径：从「任务管理」出发找公共标签条。
      const anchors = document.querySelectorAll('[class*="tab"], [role="tab"], button')
      for (const el of anchors) {
        if (visibleLabel(el) !== '任务管理') continue
        let container = el.parentElement
        for (let hop = 0; container !== null && hop < 4; hop += 1) {
          const children = Array.from(container.children)
          const hasSiblingTool = children.some((c) => {
            const t = visibleLabel(c)
            return t === '文件' || t === '浏览器' || t === '源代码管理' || t === '终端'
          })
          const looksLikeTabs = children.filter((c) => /tab/i.test(String(c.className))).length >= 2
          if ((hasSiblingTool || looksLikeTabs) && !isLeftRail(container)) {
            return { strip: container, sampleTab: el }
          }
          container = container.parentElement
        }
      }

      // —— 回退路径：精确「终端」的多子条，排除左栏。
      for (const el of anchors) {
        if (visibleLabel(el) !== '终端') continue
        const parent = el.parentElement
        if (parent === null) continue
        if (parent.querySelectorAll(':scope > *').length >= 3 && !isLeftRail(parent)) {
          return { strip: parent, sampleTab: el }
        }
      }
      return undefined
    }

    /**
     * 克隆一个原生工具栏按钮作为 witness 入口：保留类名/结构，替换图标与文案。
     * @param {Element} sibling 原生参考按钮。
     */
    function buildClonedEntry(sibling) {
      const clone = /** @type {HTMLElement} */ (sibling.cloneNode(true))
      clone.removeAttribute('id')
      clone.setAttribute(ROW_ATTR, '')
      clone.setAttribute('aria-label', LABEL)
      clone.setAttribute('title', 'Witness —— 只读旁路观察员')
      // 替换图标（第一个 svg）与文本（最深的纯文本节点）。
      const svg = clone.querySelector('svg')
      if (svg !== null) {
        const holder = document.createElement('span')
        holder.innerHTML = ICON
        svg.replaceWith(holder.firstChild)
      }
      let replacedText = false
      const walker = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT)
      /** @type {Text[]} */
      const texts = []
      while (walker.nextNode()) texts.push(/** @type {Text} */ (walker.currentNode))
      for (const node of texts) {
        if ((node.textContent ?? '').trim() === '') continue
        if (!replacedText) {
          // 第一段非空文本 = 主标题 → Witness。
          node.textContent = LABEL
          replacedText = true
        } else {
          // 其余文本（如卡片描述）清空，避免残留原工具文案。
          node.textContent = ''
        }
      }
      if (!replacedText && svg === null) {
        // 既无文本也无图标的怪异按钮：塞进一个图标兜底。
        const holder = document.createElement('span')
        holder.innerHTML = ICON
        clone.appendChild(holder.firstChild)
      }
      clone.addEventListener('click', (event) => {
        event.preventDefault()
        event.stopPropagation()
      })
      return clone
    }

    /**
     * 入口注入总控：优先新壳层右栏（按已知文字找兄弟并克隆），回退老壳层左栏。
     * 返回卸载函数。
     */
    function mountEntry(controller) {
      if (typeof document === 'undefined') return () => {}
      if (document.querySelector(`[${ROW_ATTR}]`) !== null) return () => {}

      /** @type {HTMLElement | undefined} */
      let currentNode
      /** @type {Element | undefined} */
      let home
      /** @type {'dock' | 'legacy' | undefined} */
      let currentMode
      // 停靠栏可能晚于插件挂载（空状态卡/标签条都是动态渲染）。
      // 先等 LEGACY_AFTER_MS；期间 dock 一出现立即迁入。超时才落到左栏兜底，
      // 且兜底后仍持续等待升级 —— 不再"一次定终身"。
      const startedAt = Date.now()
      const LEGACY_AFTER_MS = 5000

      // 打开态高亮：单一订阅驱动当前入口（重建入口也不会叠加订阅）。
      controller.subscribe(() => {
        const el = currentNode
        if (el === undefined) return
        if (controller.state.open) {
          el.setAttribute('data-active', '')
          el.setAttribute('aria-selected', 'true')
        } else {
          el.removeAttribute('data-active')
          el.setAttribute('aria-selected', 'false')
        }
      })

      const rootObserver = new MutationObserver(() => { tryPlace() })
      const waitObserver = new MutationObserver(() => { tryPlace() })

      /** 构造老壳层的左栏行按钮。 */
      function buildLegacyEntry() {
        const el = document.createElement('button')
        el.type = 'button'
        el.setAttribute(ROW_ATTR, '')
        el.className = 'wit-entry'
        el.setAttribute('aria-label', LABEL)
        el.title = 'Witness —— 只读旁路观察员'
        el.innerHTML = `<span class="wit-entryIcon">${ICON}</span><span class="wit-entryLabel">${LABEL}</span>`
        return el
      }

      function removeCurrent() {
        try { currentNode?.remove() } catch { /* 已移除 */ }
        currentNode = undefined
        placedFlag = false
      }

      /** 是否已处于期望位置（连接且在 home 内）。 */
      let placedFlag = false

      function attach(el, parent) {
        parent.appendChild(el)
        currentNode = el
        home = parent
        placedFlag = true
        rootObserver.observe(parent, { childList: true, subtree: true })
      }

      function tryPlace() {
        // —— 停靠栏就绪？出现即用/迁移到它（优先级永远最高）。
        const dock = findDockStrip()
        if (dock !== undefined) {
          const existing = dock.strip.querySelector(`[${ROW_ATTR}]`)
          if (existing !== null) {
            // 已在停靠栏里（可能是上次放置的）：仅收回引用。
            if (currentNode !== existing) removeCurrent()
            currentNode = /** @type {HTMLElement} */ (existing)
            home = dock.strip
            currentMode = 'dock'
            placedFlag = true
            return
          }
          if (currentMode !== 'dock') removeCurrent()
          const el = buildClonedEntry(dock.sampleTab)
          wire(el)
          attach(el, dock.strip)
          currentMode = 'dock'
          return
        }

        // —— 停靠栏未出现：legacy 已放置则原地等升级；否则超时后才落左栏。
        if (currentMode === 'legacy' && currentNode !== undefined && currentNode.isConnected) return
        if (Date.now() - startedAt < LEGACY_AFTER_MS) return

        const column = document.querySelector('[data-pane="sidebar"], [class*="sidebarCol"]')
        if (column === null) return
        const rootEl = column.querySelector('[class*="logoRow"]')?.parentElement ?? column.firstElementChild
        if (rootEl === null || rootEl === undefined) return
        const existingLegacy = rootEl.querySelector(`[${ROW_ATTR}]`)
        if (existingLegacy !== null) {
          currentNode = /** @type {HTMLElement} */ (existingLegacy)
          home = rootEl
          currentMode = 'legacy'
          placedFlag = true
          return
        }
        const anchorButton = rootEl.querySelector('button[class*="newSession"]')
          ?? Array.from(rootEl.children).find((child) => child.tagName === 'BUTTON')
        if (anchorButton === undefined) return
        removeCurrent()
        const el = buildLegacyEntry()
        wire(el)
        attach(el, rootEl)
        currentMode = 'legacy'
      }

      /** 点击行为（打开态高亮由外层单一订阅统一驱动）。 */
      function wire(el) {
        el.addEventListener('click', (event) => {
          event.preventDefault()
          event.stopPropagation()
          controller.toggle()
        })
      }

      waitObserver.observe(document.body, { childList: true, subtree: true })
      tryPlace()

      return () => {
        waitObserver.disconnect()
        rootObserver.disconnect()
        try { currentNode?.remove() } catch { /* 已移除 */ }
      }
    }

    // ══════════════════════════════════════════ §5 面板视图（React）

    const h = React.createElement

    /** 渲染错误兜底：把异常显示在面板里而不是无声空白。 */
    class Boundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: undefined }
      }
      static getDerivedStateFromError(error) {
        return { error }
      }
      render() {
        if (this.state.error !== undefined) {
          return h('div', { className: 'wit-errorCard' },
            'Witness 面板渲染出错（不影响主界面）：\n',
            String(this.state.error?.stack ?? this.state.error),
          )
        }
        return this.props.children
      }
    }

    /** 右下角模型选择控件：复用通用 llm 配置的提供商/模型清单。 */
    function ModelPicker(props) {
      const { controller } = props
      const catalog = controller.state.catalog
      const pref = controller.modelPref

      if (catalog === undefined) {
        return h('select', {
          className: 'wit-modelPick',
          disabled: true,
          title: controller.state.catalogError ?? '正在加载模型列表…',
        }, h('option', {}, controller.state.catalogError !== undefined ? '模型列表不可用' : '模型…'))
      }

      /** @type {any[]} */
      const children = [
        h('option', { key: 'auto', value: 'auto' },
          catalog.default ? `跟随默认（${catalog.default.provider}/${catalog.default.model}）` : '跟随默认'),
      ]
      for (const provider of catalog.providers) {
        const models = Array.isArray(provider.models) ? provider.models : []
        const display = typeof provider.label === 'string' && provider.label !== '' ? provider.label : provider.name
        if (models.length === 0) {
          children.push(h('option', { key: `p-${provider.name}`, value: `p:${provider.name}`, disabled: true }, display))
          continue
        }
        children.push(h('optgroup', { key: `g-${provider.name}`, label: display },
          models.map((modelId) => h('option', {
            key: `${provider.name}/${modelId}`,
            value: `m:${provider.name}::${modelId}`,
          }, `${display}/${modelId}`))),
        )
      }

      const selected = pref === undefined ? 'auto' : `m:${pref.provider}::${pref.model}`
      return h('select', {
        className: 'wit-modelPick',
        title: '本次提问使用的模型（复用通用提供商配置；默认跟随全局设置）',
        value: selected,
        onChange: (event) => {
          const value = String(event.target.value ?? 'auto')
          if (value === 'auto' || value.startsWith('p:')) {
            controller.setModelPref(undefined)
            return
          }
          if (value.startsWith('m:')) {
            const rest = value.slice(2)
            const sep = rest.indexOf('::')
            if (sep > 0) {
              controller.setModelPref({ provider: rest.slice(0, sep), model: rest.slice(sep + 2) })
              return
            }
          }
          controller.setModelPref(undefined)
        },
      }, children)
    }

    /** 受控自动增高 textarea + 斜杠提示 + 底部行（脚注 | 模型选择 · 发送）。 */
    function Composer(props) {
      const { onSend, busy, onCancel, controller } = props
      const [value, setValue] = React.useState('')
      const [hintIndex, setHintIndex] = React.useState(0)
      const ref = React.useRef(null)
      const editing = controller.state.editing

      // 进入/切换编辑目标时：预填原文并聚焦；退出编辑则清空输入。
      React.useEffect(() => {
        if (editing !== undefined) {
          setValue(editing.text)
          ref.current?.focus()
        } else {
          setValue('')
        }
      }, [editing?.id])

      const hints = value.startsWith('/')
        ? COMMANDS.filter((cmd) => cmd.name.startsWith(value.split(' ')[0].toLowerCase()))
        : []

      const submit = () => {
        const text = value.trim()
        if (text === '' || busy) return
        setValue('')
        setHintIndex(0)
        if (editing !== undefined) void controller.resendEdited(text)
        else onSend(text)
      }

      const onKeyDown = (event) => {
        if (hints.length > 0) {
          if (event.key === 'ArrowDown') {
            event.preventDefault()
            setHintIndex((i) => Math.min(i + 1, hints.length - 1))
            return
          }
          if (event.key === 'ArrowUp') {
            event.preventDefault()
            setHintIndex((i) => Math.max(i - 1, 0))
            return
          }
          if (event.key === 'Tab' || (event.key === 'Enter' && hints.length > 0 && value.trimEnd() === value.split(' ')[0])) {
            event.preventDefault()
            setValue(`${hints[hintIndex].name} `)
            return
          }
        }
        if (event.key === 'Enter' && !event.shiftKey) {
          event.preventDefault()
          submit()
        }
      }

      React.useEffect(() => {
        const el = ref.current
        if (el === null) return
        el.style.height = 'auto'
        el.style.height = `${Math.min(el.scrollHeight, 160)}px`
      }, [value])

      return h('div', { className: 'wit-composer' },
        editing !== undefined
          ? h('div', { className: 'wit-editBanner' },
            `✎ 正在编辑这条消息——发送后将删除它及其后的全部对话，从此处重新开始`,
            h('button', { type: 'button', className: 'wit-actionBtn', onClick: () => controller.cancelEdit() }, '✕ 取消'),
          )
          : null,
        h('div', { className: 'wit-hints', 'data-open': hints.length > 0 ? '' : undefined },
          hints.map((cmd, index) => h('button', {
            key: cmd.name,
            type: 'button',
            className: 'wit-hint',
            'data-sel': index === hintIndex ? '' : undefined,
            onMouseDown: (event) => { event.preventDefault(); setValue(`${cmd.name} `) },
          }, cmd.name, h('span', { className: 'wit-hintDesc' }, cmd.desc))),
        ),
        h('div', { className: 'wit-inputRow' },
          h('textarea', {
            ref,
            className: 'wit-input',
            placeholder: '问点什么，或输入 / 使用命令…',
            value,
            rows: 1,
            onChange: (event) => setValue(event.target.value),
            onKeyDown,
          }),
        ),
        h('div', { className: 'wit-footRow' },
          h('div', { className: 'wit-footnote' }, '只读旁路 · 不影响主会话'),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
            h(ModelPicker, { controller }),
            busy
              ? h('button', { type: 'button', className: 'wit-stop', onClick: onCancel }, '停止')
              : h('button', { type: 'button', className: 'wit-send', disabled: value.trim() === '', onClick: submit }, '发送'),
          ),
        ),
      )
    }

    /** 紧凑数字格式：≥1000 显示为 1.2k。 */
    function compactNumber(value) {
      const n = Number(value)
      if (!Number.isFinite(n) || n < 0) return '0'
      if (n >= 10_000) return `${Math.round(n / 1000)}k`
      if (n >= 1_000) return `${(n / 1000).toFixed(1)}k`
      return String(Math.round(n))
    }

    /** 缓存命中率文本（无缓存数据时返回 undefined）。 */
    function cacheHitText(usage) {
      const read = Number(usage?.cacheReadTokens)
      if (!Number.isFinite(read) || read <= 0) return undefined
      const input = Number(usage?.inputTokens)
      const denom = read + (Number.isFinite(input) && input > 0 ? input : 0)
      if (!(denom > 0)) return `缓存 ${compactNumber(read)}`
      return `缓存命中 ${Math.round((read / denom) * 100)}%`
    }

    /** 单条回答的指标脚注（路由 · 耗时 · 步数 · LLM/工具计时 · token · 缓存）。 */
    function metricsLine(metrics) {
      if (metrics === undefined || metrics === null) return undefined
      const parts = []
      if (typeof metrics.route === 'string' && metrics.route !== '') parts.push(metrics.route)
      const ms = Number(metrics.durationMs)
      if (Number.isFinite(ms) && ms > 0) {
        parts.push(ms >= 60_000 ? `${Math.floor(ms / 60_000)}m${Math.round((ms % 60_000) / 1000)}s` : `${(ms / 1000).toFixed(1)}s`)
      }
      // 轮数（步数）：工具循环走了几步、调了几次工具。
      const steps = Number(metrics.steps)
      if (Number.isFinite(steps) && steps > 0) {
        const tc = Number(metrics.toolCalls)
        parts.push(Number.isFinite(tc) && tc > 0 ? `第${steps}步·工${tc}次` : `第${steps}步`)
      }
      // LLM 纯调用耗时与次数。
      const llm = metrics.llm
      if (llm !== undefined && typeof llm === 'object') {
        const lms = Number(llm.ms)
        if (Number.isFinite(lms) && lms > 0) parts.push(`LLM×${llm.count} ${(lms / 1000).toFixed(1)}s`)
      }
      // 只读工具总耗时。
      let toolCountTotal = 0
      let toolMsTotal = 0
      if (metrics.tools !== undefined && typeof metrics.tools === 'object') {
        for (const entry of Object.values(metrics.tools)) {
          toolCountTotal += Number(entry?.count) || 0
          toolMsTotal += Number(entry?.totalMs) || 0
        }
      }
      if (toolCountTotal > 0) parts.push(`工具×${toolCountTotal} ${(toolMsTotal / 1000).toFixed(1)}s`)
      const usage = metrics.usage
      if (usage !== undefined && typeof usage === 'object') {
        const input = Number(usage.inputTokens)
        const output = Number(usage.outputTokens)
        if (Number.isFinite(input) && input > 0) parts.push(`↑${compactNumber(input)}`)
        if (Number.isFinite(output) && output > 0) {
          const reasoning = Number(usage.reasoningTokens)
          // 输出大头若是推理 token，直接标注——解释"为什么正文短/没有正文"。
          if (Number.isFinite(reasoning) && reasoning > 0 && reasoning / output >= 0.5) {
            parts.push(`↓${compactNumber(output)}（含推理${compactNumber(reasoning)}）`)
          } else {
            parts.push(`↓${compactNumber(output)}`)
          }
        }
        const hit = cacheHitText(usage)
        if (hit !== undefined) parts.push(hit)
      }
      return parts.length > 0 ? parts.join(' · ') : undefined
    }

    /** 会话累计统计条文案（无有效数据时返回 undefined）。 */
    function statsLine(stats) {
      if (stats === undefined || stats === null || !(Number(stats.jobs) > 0)) return undefined
      const avgMs = stats.totalMs > 0 ? stats.totalMs / stats.jobs : 0
      const parts = [`${stats.jobs} 答`]
      if (Number(stats.steps) > 0) parts.push(`${stats.steps} 步`)
      parts.push(`↑${compactNumber(stats.inputTokens)}`, `↓${compactNumber(stats.outputTokens)}`)
      const hit = cacheHitText({ cacheReadTokens: stats.cacheReadTokens, inputTokens: stats.inputTokens })
      if (hit !== undefined) parts.push(hit)
      if (avgMs > 0) parts.push(`均 ${(avgMs / 1000).toFixed(1)}s`)
      return parts.join(' · ')
    }

    /** 会话累计统计的悬停详情（LLM/工具耗时分解）。 */
    function statsDetail(stats) {
      if (stats === undefined || stats === null || !(Number(stats.jobs) > 0)) return undefined
      const lines = []
      const llmMs = Number(stats.llmMs)
      if (Number.isFinite(llmMs) && llmMs > 0) lines.push(`模型调用累计 ${(llmMs / 1000).toFixed(1)}s（${stats.jobs} 题）`)
      if (Number(stats.toolCalls) > 0) lines.push(`只读工具累计 ${stats.toolCalls} 次，占其余时间`)
      lines.push(`整题累计 ${(Number(stats.totalMs) / 1000).toFixed(1)}s`)
      return lines.join('\n')
    }

    /** 单条回答指标的悬停详情（逐工具耗时分解）。 */
    function metricsDetail(metrics) {
      if (metrics === undefined || metrics === null) return undefined
      const lines = []
      const llm = metrics.llm
      if (llm !== undefined && typeof llm === 'object') {
        lines.push(`模型调用 ×${llm.count} · ${(Number(llm.ms) / 1000).toFixed(1)}s`)
      }
      if (metrics.tools !== undefined && typeof metrics.tools === 'object') {
        for (const [name, entry] of Object.entries(metrics.tools)) {
          lines.push(`${name} ×${entry?.count ?? 0} · ${((Number(entry?.totalMs) || 0) / 1000).toFixed(2)}s`)
        }
      }
      return lines.length > 0 ? `本次回答耗时分解：\n${lines.join('\n')}` : undefined
    }

    /** 灰色可折叠思考过程。live=true 为流式直播：默认展开、跟随滚动到底部。 */
    function ReasoningFold(props) {
      const live = props.live === true
      const [open, setOpen] = React.useState(live)
      const bodyRef = React.useRef(null)
      React.useEffect(() => {
        if (live && open && bodyRef.current !== null) {
          bodyRef.current.scrollTop = bodyRef.current.scrollHeight
        }
      }, [live, open, props.text])
      return h('div', { className: 'wit-reason' },
        h('button', {
          type: 'button',
          className: 'wit-reasonToggle',
          title: '模型的思考过程',
          onClick: () => setOpen((o) => !o),
        }, open ? '▾' : '▸', ' ', live ? '思考中…' : '思考过程'),
        open ? h('div', { className: 'wit-reasonBody', ref: bodyRef }, props.text) : null,
      )
    }

    /** 单条消息气泡。 */
    /** 用户消息下方动作行：复制 / 编辑（编辑重发会截断其后对话）。 */
    function UserActions(props) {
      const { message, controller, busy } = props
      // 刚发出尚未被服务端确认的消息（pending- 前缀）没有稳定 id，不可编辑。
      const editable = busy !== true && !String(message.id ?? '').startsWith('pending-')
      const [copied, setCopied] = React.useState(false)
      const doCopy = async () => {
        try {
          await navigator.clipboard.writeText(String(message.text ?? ''))
          setCopied(true)
          setTimeout(() => setCopied(false), 1_200)
        } catch (copyError) {
          console.warn('[dsh-witness] copy failed:', copyError)
        }
      }
      return h('div', { className: 'wit-msgActions' },
        h('button', { type: 'button', className: 'wit-actionBtn', onClick: () => { void doCopy() } }, copied ? '✓ 已复制' : '⧉ 复制'),
        editable ? h('button', {
          type: 'button',
          className: 'wit-actionBtn',
          title: '编辑后重新发送；其后对话将被截断并从这条重新开始',
          onClick: () => controller.beginEdit(message),
        }, '✎ 编辑') : null,
      )
    }

    function Bubble(props) {
      const { message, streaming, controller, busy } = props
      const time = new Date(message.time ?? Date.now())
      const hhmm = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`
      const metricText = message.role === 'witness' && message.kind === 'text' ? metricsLine(message.metrics) : undefined
      const reasoningText = message.role === 'witness' && typeof message.reasoning === 'string' && message.reasoning.trim() !== ''
        ? message.reasoning
        : undefined
      // Markdown 渲染：内置渲染器处理全部正文气泡；错误提示保持纯文本。
      // 渲染器任何异常都降级为纯文本——绝不让气泡把整个面板炸掉。
      let bodyNode = message.text
      if (message.kind !== 'error') {
        try {
          bodyNode = renderMarkdown(String(message.text ?? ''), h, `msg-${message.id ?? 'stream'}`)
        } catch (renderError) {
          console.warn('[dsh-witness] markdown render failed, fallback to plain text:', renderError)
        }
      }
      const bubble = h('div', { className: 'wit-bubble', 'data-role': message.role, 'data-kind': message.kind ?? 'text' },
        h('div', { className: 'wit-time' }, hhmm, message.role === 'user' ? ' · 你' : ' · witness'),
        reasoningText !== undefined ? h(ReasoningFold, { text: reasoningText }) : null,
        bodyNode,
        metricText !== undefined
          ? h('div', {
            className: 'wit-metrics',
            title: metricsDetail(message.metrics) ?? '本次回答的用量指标',
          }, metricText)
          : null,
      )
      // 用户消息：气泡下方挂 复制/编辑 动作行（悬停显现）。
      if (message.role === 'user' && controller !== undefined) {
        return h('div', { className: 'wit-userWrap' },
          bubble,
          h(UserActions, { message, controller, busy }),
        )
      }
      return bubble
    }

    /** 面板主体。embedded=true 时运行在原生停靠标签内（隐藏浮层专用的 ✕）。 */
    function Panel(props) {
      const { controller, embedded } = props
      const [, force] = React.useReducer((n) => n + 1, 0)

      React.useEffect(() => controller.subscribe(force), [controller])
      React.useEffect(() => {
        if (!embedded) return
        controller.setEmbedded(true)
        return () => controller.setEmbedded(false)
      }, [controller, embedded])

      // 刷新按钮的瞬时反馈：busy（⟳ 旋转）→ ok/fail 提示 → 自动归位。
      const [refreshState, setRefreshState] = React.useState('idle')
      const doRefresh = React.useCallback(async () => {
        setRefreshState((current) => {
          if (current === 'busy') return current
          void (async () => {
            try {
              await controller.refresh()
              await controller.ensureCatalog()
              setRefreshState('ok')
            } catch {
              setRefreshState('fail')
            }
            setTimeout(() => setRefreshState('idle'), 1400)
          })()
          return 'busy'
        })
      }, [controller])

      // 等待计时：busy 期间每秒累加，让"模型在思考"与"意外卡死"可分辨。
      const busyStartedRef = React.useRef(undefined)
      const [, tickNow] = React.useReducer((n) => n + 1, 0)
      const busy = controller.state.busy
      React.useEffect(() => {
        if (busy) {
          if (busyStartedRef.current === undefined) busyStartedRef.current = Date.now()
          const timer = setInterval(tickNow, 1000)
          return () => clearInterval(timer)
        }
        busyStartedRef.current = undefined
        return undefined
      }, [busy])
      const elapsedSec = busy && busyStartedRef.current !== undefined
        ? Math.max(0, Math.floor((Date.now() - busyStartedRef.current) / 1000))
        : 0

      const state = controller.state
      const target = state.target
      const totalsText = statsLine(state.stats)

      return h('div', { className: 'wit-panel', 'data-dsh-witness-inner': '' },
        // ── 头部
        h('div', { className: 'wit-header' },
          h('div', { style: { flex: 1, minWidth: 0 } },
            h('h3', { className: 'wit-title' }, 'Witness'),
            h('div', { className: 'wit-subtitle' },
              target?.sessionId
                ? `观察中：${target.title ?? target.sessionId}${target.cwd ? ` · ${target.cwd}` : ''}`
                : '未选择会话 —— 请在左侧会话列表点选一个会话作为观察对象'),
          ),
          refreshState === 'ok' || refreshState === 'fail'
            ? h('span', { className: 'wit-refreshNote', 'data-ok': refreshState === 'ok' ? '' : undefined },
              refreshState === 'ok' ? '✓ 已刷新' : '✕ 刷新失败')
            : null,
          h('button', {
            type: 'button',
            className: 'wit-iconButton',
            title: '刷新 witness 状态与会话日志',
            'data-spin': refreshState === 'busy' ? '' : undefined,
            onClick: () => { void doRefresh() },
          }, '⟳'),
          embedded === true ? null : h('button', {
            type: 'button',
            className: 'wit-iconButton',
            title: '关闭面板',
            onClick: () => controller.close(),
          }, '✕'),
        ),

        // ── 状态条
        h('div', { className: 'wit-status' },
          state.busy ? h('span', { className: 'wit-spinner' }) : null,
          state.busy
            ? h('span', {
              className: 'wit-elapsed',
              'data-stale': elapsedSec >= 90 ? '' : undefined,
              title: elapsedSec >= 90 ? '超过 90 秒仍未收到上游响应——可能是模型在深度思考，也可能是上游卡死；可点击"停止"后换模型重试' : undefined,
            }, `⏱ 已等待 ${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(elapsedSec % 60).padStart(2, '0')}`)
            : null,
          state.activity ? h('span', { className: 'wit-activity' }, state.activity) : null,
          state.statusText ? h('span', {}, state.statusText) : null,
          !state.busy && !state.activity ? h('span', {}, '空闲 · 只读模式') : null,
        ),

        // ── 用量累计条（有回答历史才显示）
        totalsText !== undefined
          ? h('div', { className: 'wit-statsRow', title: statsDetail(state.stats) ?? 'Witness 自身模型调用的累计用量' }, '📊 ', totalsText)
          : null,

        // ── 消息区
        h('div', { className: 'wit-messages' },
          state.chat.length === 0 && state.streaming === undefined && state.streamingReasoning === undefined
            ? h('div', { className: 'wit-empty' },
              'Witness 是一位永久只读的观察者：它会在每次回答前同步最新会话日志，',
              h('br'), '结合项目文件帮你把握开发进展。',
              h('br'), '试试："目前项目进展如何？" 或 "/help"。')
            : state.chat.map((message) => h(Bubble, { key: message.id, message, controller, busy: state.busy })),
          state.streamingReasoning
            ? h(ReasoningFold, { key: `reason-${state.streamingReasoning.jobId}`, text: state.streamingReasoning.text, live: true })
            : null,
          state.streaming
            ? h(Bubble, {
              message: { id: `stream-${state.streaming.jobId}`, role: 'witness', text: state.streaming.text || '…', time: Date.now() },
              streaming: true,
            })
            : null,
        ),

        // ── 输入区（底部行右下角为模型选择 + 发送）
        h(Composer, {
          controller,
          busy: state.busy,
          onSend: (text) => { void controller.send(text) },
          onCancel: () => { void controller.cancelActive() },
        }),
      )
    }

    /**
     * 把面板挂到 body（fixed 停靠层，不依赖壳层容器 —— 任何壳层都能渲染）。
     * 打开态由 data-open 控制；Esc 可关闭。
     */
    function mountPanel(controller) {
      if (typeof document === 'undefined') return () => {}
      const host = document.createElement('div')
      host.setAttribute('data-dsh-witness-view', '')

      const syncOpen = () => {
        if (controller.state.open) host.setAttribute('data-open', '')
        else host.removeAttribute('data-open')
      }
      syncOpen()
      const unsubscribe = controller.subscribe(syncOpen)

      const onKeyDown = (event) => {
        if (event.key === 'Escape' && controller.state.open) controller.close()
      }
      document.addEventListener('keydown', onKeyDown)

      document.body.appendChild(host)
      const root = ReactDOMClient.createRoot(host)
      root.render(h(Boundary, null, h(Panel, { controller })))

      return () => {
        document.removeEventListener('keydown', onKeyDown)
        unsubscribe()
        try { root.unmount() } catch { /* 已卸载 */ }
        host.remove()
      }
    }

    // ═════════════════════════════════════════════ §6 apply 装配

    /** 必需服务（fiber 注入等待）。 */
    exports.inject = ['sessions']

    /**
     * @param {object} ctx 客户端根 context。
     */
    exports.apply = function apply(ctx) {
      try {
        injectStyles()
      } catch (error) {
        console.warn('[dsh-witness] style injection failed:', error)
        return
      }

      const api = new WitnessApi()
      const controller = new WitnessController(api)

      // 会话定位轮询：从 sessions 列表快照读取当前选中会话与其 cwd。
      const sessions = ctx.get('sessions')
      let lastSignature = ''
      const syncTarget = () => {
        try {
          const snapshot = sessions.list.getSnapshot()
          const currentId = snapshot.current
          if (currentId === undefined) {
            if (lastSignature !== '') {
              lastSignature = ''
              controller.setTarget(undefined)
            }
            return
          }
          const row = snapshot.byId[currentId]
          const signature = `${currentId}|${row?.title ?? ''}|${row?.cwd ?? ''}`
          if (signature === lastSignature) return
          lastSignature = signature
          controller.setTarget({ sessionId: currentId, title: row?.title, cwd: row?.cwd })
        } catch {
          // sessions 服务尚未就绪时静默重试。
        }
      }
      syncTarget()
      let unsubscribeSessions
      try {
        unsubscribeSessions = sessions.list.subscribe(syncTarget)
      } catch {
        unsubscribeSessions = undefined
      }
      const pollTimer = setInterval(syncTarget, 1500)

      // ════════ UI 挂载：优先 dsh-better-sidebar 原生标签，回退独立入口+停靠层 ════════
      const disposers = []

      /** 按尺寸生成眼睛图标 HTML（原生标签的 icon 回调用）。 */
      function eyeIconHtml(size) {
        return ICON
          .replace(/width="\d+"/, `width="${size}"`)
          .replace(/height="\d+"/, `height="${size}"`)
      }

      let fallbackEntry = () => {}
      let fallbackPanel = () => {}
      let fallbackActive = false

      /** 启用回退 UI（自适应 DOM 入口 + 右侧固定停靠层）。 */
      function enableFallback() {
        if (fallbackActive) return
        fallbackActive = true
        try { fallbackEntry = mountEntry(controller) } catch (error) {
          console.warn('[dsh-witness] entry mount failed:', error)
        }
        try { fallbackPanel = mountPanel(controller) } catch (error) {
          console.error('[dsh-witness] panel mount failed:', error)
        }
      }

      /** 关闭回退 UI（原生标签注册成功后调用）。 */
      function disableFallback() {
        if (!fallbackActive) return
        fallbackActive = false
        try { fallbackEntry() } catch { /* 已移除 */ }
        try { fallbackPanel() } catch { /* 已移除 */ }
      }

      /**
       * 尝试通过 ctx.betterSidebar 注册为原生停靠标签（与文件/终端/浏览器同源同权：
       * 出现在 + 菜单、可关闭、有标签页手感）。成功返回 true。
       */
      function tryNativeAttach() {
        const bs = ctx.get('betterSidebar')
        if (bs === undefined || typeof bs.registerTab !== 'function') return false
        try {
          const disposeTab = bs.registerTab({
            id: 'witness',
            title: () => 'Witness',
            icon: (size) => h('span', {
              style: { display: 'inline-flex' },
              dangerouslySetInnerHTML: { __html: eyeIconHtml(size) },
            }),
            order: 65,
            single: true,
            component: () => h(Panel, { controller, embedded: true }),
          })
          disposers.push(disposeTab)
          disableFallback()
          console.info('[dsh-witness] 已注册为 better-sidebar 原生标签')
          return true
        } catch (error) {
          console.warn('[dsh-witness] native tab register failed:', error)
          return false
        }
      }

      // 首次尝试；失败则先上回退 UI，并持续探测 better-sidebar 就绪后无缝升级。
      if (!tryNativeAttach()) {
        enableFallback()
        const probeTimer = setInterval(() => {
          if (tryNativeAttach()) clearInterval(probeTimer)
        }, 1000)
        const giveUpTimer = setTimeout(() => clearInterval(probeTimer), 30_000)
        disposers.push(() => { clearInterval(probeTimer); clearTimeout(giveUpTimer) })
      }

      ctx.effect(() => () => {
        clearInterval(pollTimer)
        unsubscribeSessions?.()
        for (const dispose of disposers.splice(0)) {
          try { dispose() } catch { /* 卸载容错 */ }
        }
        controller.events?.close()
      }, 'dsh-witness: ui mounts')
    }

    exports.apply.inject = exports.inject
    return module.exports
  },
})
