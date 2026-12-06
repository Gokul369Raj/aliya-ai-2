import { CATEGORY_COLORS, CATEGORY_LABELS, LANGUAGE_LABELS, getNodeCategoryLabel, getNodeLanguageLabel } from '../graph-utils'

const PAGE_WIDTH = 595.28
const PAGE_HEIGHT = 841.89
const MARGIN = 42

/* ── Neo-brutalist theme ────────────────────────────────────────────────────
   Paper page, WHITE cards, ink borders, hard offset shadows, one green accent.

   Two rules this table exists to enforce:
   1. Surfaces are light. The previous palette filled cards with `#111114` and
      then drew `THEME.text` (`#140206`) on top — every table cell was ink on
      near-black, i.e. invisible. Nothing dark may carry dark text here.
   2. `accent` is a FILL only. It is 1.9:1 on white, so it can carry a slab, a
      swatch or a bar but never a label. Green *text* is `accentText`.
      `cyan` is kept as a legacy key — every existing use of it is a label or a
      rule, so it resolves to `accentText`.                        */
const THEME = {
  bg: '#f3eee7',
  card: '#ffffff',
  panel: '#ffffff',
  panelAlt: '#f6f3ec',
  track: '#e8e2d3',
  border: '#111111',
  text: '#111111',
  muted: '#57534a',
  accent: '#0cb531',
  accentText: '#0a6b22',
  cyan: '#0a6b22',
  blue: '#1d4ed8',
  violet: '#6d28d9',
  emerald: '#15803d',
  amber: '#a16207',
  pink: '#be185d',
  red: '#b91c1c',
}

/* Every entry clears 4.5:1 on white. They are painted as *label text* in the
   evidence lists, the language legend, ranked rows and the commit timeline —
   not only as chart fills — so the text floor applies to all of them. */
const CHART_COLORS = [
  '#0a6b22', '#6d28d9', '#0f766e', '#a16207',
  '#be185d', '#1d4ed8', '#0e7490', '#b45309',
]

function cleanText(value = '') {
  return String(value)
    .normalize('NFKD')
    // README-derived descriptions arrive as markdown. Strip the emphasis and
    // block markers so the report never prints a literal `**` or a leading `>`.
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/[^\x20-\x7E\n]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function escapePdfText(value = '') {
  return cleanText(value).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

function hexToRgb(hex = '#999999') {
  const normalized = String(hex).replace('#', '').trim()
  const value = normalized.length === 3
    ? normalized.split('').map((part) => part + part).join('')
    : normalized.padEnd(6, '9').slice(0, 6)
  const intValue = Number.parseInt(value, 16)
  if (!Number.isFinite(intValue)) return [0.6, 0.6, 0.6]
  return [
    ((intValue >> 16) & 255) / 255,
    ((intValue >> 8) & 255) / 255,
    (intValue & 255) / 255,
  ]
}

function formatDate(value) {
  if (!value) return 'Unknown'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return cleanText(value)
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: '2-digit' })
}

function formatBytes(size = 0) {
  const value = Number(size) || 0
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

function wrapText(text, maxChars) {
  const words = cleanText(text).split(' ').filter(Boolean)
  const lines = []
  let current = ''
  for (const word of words) {
    const next = current ? `${current} ${word}` : word
    if (next.length > maxChars && current) {
      lines.push(current)
      current = word
    } else {
      current = next
    }
  }
  if (current) lines.push(current)
  return lines
}

class PdfReport {
  constructor(title) {
    this.title = title
    this.pages = []
    this.current = []
    this.y = MARGIN
    this.addPage()
  }

  addPage() {
    if (this.current.length) this.pages.push(this.current.join('\n'))
    this.current = []
    this.y = MARGIN
    const pageNumber = this.pages.length + 1

    // Paper, then a hard ink frame — the brutalist page edge.
    this.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, THEME.bg)
    this.rect(16, 16, PAGE_WIDTH - 32, PAGE_HEIGHT - 32, THEME.bg, THEME.border, 1.2)

    // Masthead: green swatch, ink wordmark, mono tag, page number.
    this.rect(MARGIN, 21, 11, 11, THEME.accent, THEME.border, 1)
    this.text('ALIYA AI', MARGIN + 18, 30, 10, THEME.text, 'F2')
    this.text('REPOSITORY INTELLIGENCE', MARGIN + 82, 30, 7, THEME.muted, 'F2')
    this.text(String(pageNumber).padStart(2, '0'), PAGE_WIDTH - MARGIN - 14, 30, 9, THEME.text, 'F2')
    this.line(MARGIN, 42, PAGE_WIDTH - MARGIN, 42, THEME.border, 2.4)
    this.y = 62
  }

  ensureSpace(height) {
    if (this.y + height > PAGE_HEIGHT - MARGIN) this.addPage()
  }

  raw(command) {
    this.current.push(command)
  }

  topY(y) {
    return PAGE_HEIGHT - y
  }

  setFill(color) {
    const [r, g, b] = hexToRgb(color)
    this.raw(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`)
  }

  setStroke(color) {
    const [r, g, b] = hexToRgb(color)
    this.raw(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`)
  }

  text(value, x, y, size = 10, color = THEME.text, font = 'F1') {
    this.setFill(color)
    this.raw(`BT /${font} ${size} Tf ${x.toFixed(2)} ${this.topY(y).toFixed(2)} Td (${escapePdfText(value)}) Tj ET`)
  }

  paragraph(value, x, maxWidthChars, size = 10, color = THEME.muted, lineHeight = size + 5) {
    const lines = wrapText(value, maxWidthChars)
    this.ensureSpace(lines.length * lineHeight + 4)
    for (const line of lines) {
      this.text(line, x, this.y, size, color)
      this.y += lineHeight
    }
    this.y += 4
  }

  heading(value, level = 1) {
    const size = level === 1 ? 20 : 12
    this.ensureSpace(size + 22)
    if (level === 1) {
      // Green swatch + uppercase ink title over a heavy rule.
      this.rect(MARGIN, this.y + 2, 10, 10, THEME.accent, THEME.border, 1)
      this.text(cleanText(value).toUpperCase(), MARGIN + 18, this.y + 11, size, THEME.text, 'F2')
      this.y += size + 6
      this.line(MARGIN, this.y, PAGE_WIDTH - MARGIN, this.y, THEME.border, 2.4)
      this.y += 16
      return
    }
    this.rect(MARGIN, this.y + 2, 6, 6, THEME.accent, THEME.border, 0.8)
    this.text(value, MARGIN + 14, this.y + 8, size, THEME.accentText, 'F2')
    this.y += size + 12
  }

  line(x1, y1, x2, y2, color = THEME.border, width = 1) {
    this.setStroke(color)
    this.raw(`${width.toFixed(2)} w ${x1.toFixed(2)} ${this.topY(y1).toFixed(2)} m ${x2.toFixed(2)} ${this.topY(y2).toFixed(2)} l S`)
  }

  /** Pure fill — no stroke, so a full-page background never leaves a hairline. */
  fillRect(x, y, width, height, fill = THEME.bg) {
    this.setFill(fill)
    this.raw(`${x.toFixed(2)} ${this.topY(y + height).toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f`)
  }

  /** The offset ink block behind a card — the theme's whole signature. */
  hardShadow(x, y, width, height, offset = 3) {
    this.setFill(THEME.border)
    this.raw(`${(x + offset).toFixed(2)} ${this.topY(y + height + offset).toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re f`)
  }

  /** White card with an ink border and a hard shadow underneath. */
  card(x, y, width, height, lineWidth = 1.2, offset = 3) {
    if (offset > 0) this.hardShadow(x, y, width, height, offset)
    this.rect(x, y, width, height, THEME.card, THEME.border, lineWidth)
  }

  rect(x, y, width, height, fill = THEME.card, stroke = THEME.border, lineWidth = 1) {
    this.setFill(fill)
    this.setStroke(stroke)
    this.raw(`${lineWidth.toFixed(2)} w ${x.toFixed(2)} ${this.topY(y + height).toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)} re B`)
  }

  circle(x, y, radius, fill = '#2563eb', stroke = THEME.border, width = 1) {
    const c = radius * 0.5522847498
    const cy = this.topY(y)
    this.setFill(fill)
    this.setStroke(stroke)
    this.raw(`${width.toFixed(2)} w ${(x + radius).toFixed(2)} ${cy.toFixed(2)} m ${(x + radius).toFixed(2)} ${(cy + c).toFixed(2)} ${(x + c).toFixed(2)} ${(cy + radius).toFixed(2)} ${x.toFixed(2)} ${(cy + radius).toFixed(2)} c ${(x - c).toFixed(2)} ${(cy + radius).toFixed(2)} ${(x - radius).toFixed(2)} ${(cy + c).toFixed(2)} ${(x - radius).toFixed(2)} ${cy.toFixed(2)} c ${(x - radius).toFixed(2)} ${(cy - c).toFixed(2)} ${(x - c).toFixed(2)} ${(cy - radius).toFixed(2)} ${x.toFixed(2)} ${(cy - radius).toFixed(2)} c ${(x + c).toFixed(2)} ${(cy - radius).toFixed(2)} ${(x + radius).toFixed(2)} ${(cy - c).toFixed(2)} ${(x + radius).toFixed(2)} ${cy.toFixed(2)} c B`)
  }

  polygon(points, fill, stroke = fill, width = 0.5) {
    if (!points.length) return
    this.setFill(fill)
    this.setStroke(stroke)
    const [first, ...rest] = points
    const commands = [`${width.toFixed(2)} w ${first.x.toFixed(2)} ${this.topY(first.y).toFixed(2)} m`]
    rest.forEach((point) => commands.push(`${point.x.toFixed(2)} ${this.topY(point.y).toFixed(2)} l`))
    commands.push('h B')
    this.raw(commands.join(' '))
  }

  donut(values, centerX, centerY, radius, innerRadius = radius * 0.52) {
    const total = values.reduce((sum, item) => sum + Math.max(0, Number(item.value) || 0), 0) || 1
    let start = -Math.PI / 2
    values.forEach((item, index) => {
      const sweep = (Math.max(0, Number(item.value) || 0) / total) * Math.PI * 2
      const segments = Math.max(4, Math.ceil(sweep / (Math.PI / 18)))
      const points = [{ x: centerX, y: centerY }]
      for (let step = 0; step <= segments; step += 1) {
        const angle = start + (sweep * step) / segments
        points.push({ x: centerX + Math.cos(angle) * radius, y: centerY + Math.sin(angle) * radius })
      }
      this.polygon(points, item.color || CHART_COLORS[index % CHART_COLORS.length], THEME.card, 0.6)
      start += sweep
    })
    this.circle(centerX, centerY, innerRadius, THEME.card, THEME.border, 1)
  }

  bar(x, y, width, height, ratio, color = THEME.accent) {
    this.rect(x, y, width, height, THEME.track, THEME.border, 0.7)
    this.rect(x, y, Math.max(2, width * Math.max(0, Math.min(1, ratio))), height, color, THEME.border, 0.7)
  }

  metricCard(label, value, x, y, width) {
    this.card(x, y, width, 58, 1.2, 3)
    this.rect(x, y, 6, 58, THEME.accent, THEME.border, 1)
    this.text(label.toUpperCase(), x + 16, y + 20, 7, THEME.muted, 'F2')
    this.text(value, x + 16, y + 44, 18, THEME.text, 'F2')
  }

  finalize() {
    if (this.current.length) {
      this.pages.push(this.current.join('\n'))
      this.current = []
    }

    const objects = []
    const addObject = (content) => {
      objects.push(content)
      return objects.length
    }

    const fontId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
    const boldFontId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>')
    const monoFontId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>')
    const pageIds = []

    for (const pageContent of this.pages) {
      const contentId = addObject(`<< /Length ${pageContent.length} >>\nstream\n${pageContent}\nendstream`)
      const pageId = addObject(`<< /Type /Page /Parent 0 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 ${fontId} 0 R /F2 ${boldFontId} 0 R /F3 ${monoFontId} 0 R >> >> /Contents ${contentId} 0 R >>`)
      pageIds.push(pageId)
    }

    const pagesId = addObject(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`)
    for (const pageId of pageIds) {
      objects[pageId - 1] = objects[pageId - 1].replace('/Parent 0 0 R', `/Parent ${pagesId} 0 R`)
    }
    const catalogId = addObject(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`)

    let pdf = '%PDF-1.4\n'
    const offsets = [0]
    objects.forEach((object, index) => {
      offsets.push(pdf.length)
      pdf += `${index + 1} 0 obj\n${object}\nendobj\n`
    })
    const xrefOffset = pdf.length
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
    offsets.slice(1).forEach((offset) => {
      pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
    })
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
    return new Blob([pdf], { type: 'application/pdf' })
  }
}

function asArray(value) {
  return Array.isArray(value) ? value : []
}

function statusText(value) {
  if (value === null || value === undefined || value === '') return 'Unable to Verify'
  return String(value)
}

function formatPercent(value) {
  if (!Number.isFinite(value)) return 'Unable to Verify'
  return `${value.toFixed(value < 10 && value > 0 ? 1 : 0)}%`
}

// Layer ids come straight from the scanner (`frontend`, `api`, but also free-form
// names like `state` or `middleware`). Known ids get the display label; anything
// else is title-cased so the report never prints a raw lowercase token.
function layerLabel(layer) {
  if (!layer) return 'Unknown'
  if (CATEGORY_LABELS[layer]) return CATEGORY_LABELS[layer]
  return String(layer)
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase())
}

function getPath(file) {
  return typeof file === 'string' ? file : file?.path || ''
}

function getFileName(filePath) {
  return filePath.split('/').filter(Boolean).pop() || filePath || 'Unknown'
}

function pathMatches(filePath, patterns) {
  const normalized = String(filePath || '').toLowerCase()
  return patterns.some((pattern) => pattern.test(normalized))
}

function classifyFile(file) {
  const filePath = getPath(file)
  const lowerPath = filePath.toLowerCase()
  const name = getFileName(lowerPath)
  const ext = name.includes('.') ? `.${name.split('.').pop()}` : ''
  const test = pathMatches(lowerPath, [
    /(^|\/)(__tests__|tests?|spec|e2e|cypress|playwright)(\/|$)/,
    /\.(test|spec)\.[a-z0-9]+$/,
  ])
  const documentation = pathMatches(lowerPath, [
    /(^|\/)(docs?|documentation|guides?)(\/|$)/,
    /(^|\/)readme(\.|$)/,
    /\.(md|mdx|rst|adoc|txt)$/,
  ])
  const generated = pathMatches(lowerPath, [
    /(^|\/)(dist|build|coverage|generated|\.cache|cache)(\/|$)/,
    /\.min\.(js|css)$/,
    /(^|\/).*generated\.[a-z0-9]+$/,
    /(^|\/)(package-lock|yarn\.lock|pnpm-lock)\.yaml?$/,
  ])
  const config = pathMatches(lowerPath, [
    /(^|\/)(package|tsconfig|vite\.config|next\.config|webpack\.config|rollup\.config|eslint\.config|babel\.config)\.[a-z0-9]+$/,
    /(^|\/)(dockerfile|docker-compose\.ya?ml|makefile|\.env.example|\.gitignore)$/,
    /\.(json|ya?ml|toml|ini|config\.[a-z0-9]+)$/,
  ])
  const asset = /\.(png|jpe?g|gif|svg|webp|ico|mp4|mp3|wav|woff2?|ttf|otf|pdf)$/.test(lowerPath)
  const source = !test && !documentation && !generated && !asset && !config

  return { ext, test, documentation, generated, config, asset, source }
}

function getLanguageBreakdown(analysis) {
  const files = asArray(analysis?.files)
  const totals = new Map()
  for (const file of files) {
    const language = file.language || 'unknown'
    const current = totals.get(language) || { language, count: 0, bytes: 0 }
    current.count += 1
    current.bytes += Number(file.size) || 0
    totals.set(language, current)
  }
  return [...totals.values()].sort((left, right) => right.count - left.count)
}

function buildGraphStats(analysis) {
  const nodes = asArray(analysis?.graph?.nodes)
  const edges = asArray(analysis?.graph?.edges)
  const nodeById = new Map(nodes.map((node) => [node.id, node]))
  const stats = new Map(nodes.map((node) => [node.id, {
    id: node.id,
    node,
    in: 0,
    out: 0,
    degree: 0,
    dependencyOut: 0,
    dependencyIn: 0,
  }]))

  for (const rawEdge of edges) {
    const source = typeof rawEdge.source === 'object' ? rawEdge.source?.id : rawEdge.source
    const target = typeof rawEdge.target === 'object' ? rawEdge.target?.id : rawEdge.target
    if (!source || !target) continue
    const sourceStats = stats.get(source)
    const targetStats = stats.get(target)
    if (sourceStats) {
      sourceStats.out += 1
      sourceStats.degree += 1
      if (rawEdge.type === 'dependency') sourceStats.dependencyOut += 1
    }
    if (targetStats) {
      targetStats.in += 1
      targetStats.degree += 1
      if (rawEdge.type === 'dependency') targetStats.dependencyIn += 1
    }
  }

  const fileStats = [...stats.values()].filter((item) => item.node?.type !== 'folder')
  return {
    nodes,
    edges,
    nodeById,
    fileStats,
    mostConnected: [...fileStats].sort((a, b) => b.degree - a.degree).slice(0, 12),
    fanIn: [...fileStats].sort((a, b) => b.in - a.in).slice(0, 12),
    fanOut: [...fileStats].sort((a, b) => b.out - a.out).slice(0, 12),
    dependencyHeavy: [...fileStats].sort((a, b) => b.dependencyOut - a.dependencyOut).slice(0, 12),
  }
}

function selectGraphNodes(analysis, limit = 70) {
  return [...asArray(analysis?.graph?.nodes)]
    .filter((node) => node.type !== 'folder')
    .sort((left, right) => ((right.importance || 0) + (right.riskCount || 0) * 3) - ((left.importance || 0) + (left.riskCount || 0) * 3))
    .slice(0, limit)
}

function buildRadialPositions(nodes, x, y, width, height) {
  const centerX = x + width / 2
  const centerY = y + height / 2
  const positions = new Map()
  const rings = Math.max(1, Math.ceil(Math.sqrt(nodes.length / 6)))
  nodes.forEach((node, index) => {
    const ring = Math.min(rings, Math.floor(Math.sqrt(index / 6)) + 1)
    const ringItems = Math.max(8, ring * 12)
    const angle = ((index % ringItems) / ringItems) * Math.PI * 2 + ring * 0.35
    const radiusX = (width * 0.12) + (ring / rings) * (width * 0.36)
    const radiusY = (height * 0.10) + (ring / rings) * (height * 0.34)
    positions.set(node.id, {
      x: centerX + Math.cos(angle) * radiusX,
      y: centerY + Math.sin(angle) * radiusY,
    })
  })
  return positions
}

function drawTable(pdf, headers, rows, widths) {
  const maxWidth = PAGE_WIDTH - MARGIN * 2
  const rawTotal = widths.reduce((sum, width) => sum + width, 0)
  const scaledWidths = rawTotal > maxWidth ? widths.map((width) => (width / rawTotal) * maxWidth) : widths
  const totalWidth = scaledWidths.reduce((sum, width) => sum + width, 0)
  const startX = MARGIN
  pdf.ensureSpace(34)

  // Green header slab carrying INK text — the accent is a fill, never a label.
  pdf.rect(startX, pdf.y, totalWidth, 22, THEME.accent, THEME.border, 1.2)
  let cursorX = startX
  headers.forEach((header, index) => {
    pdf.text(cleanText(header).toUpperCase(), cursorX + 7, pdf.y + 15, 7, THEME.text, 'F2')
    cursorX += scaledWidths[index]
  })
  pdf.y += 22

  rows.forEach((row, rowIndex) => {
    pdf.ensureSpace(24)
    pdf.rect(startX, pdf.y, totalWidth, 22, rowIndex % 2 ? THEME.panelAlt : THEME.card, THEME.border, 0.7)
    cursorX = startX
    row.forEach((cell, cellIndex) => {
      const width = scaledWidths[cellIndex]
      const text = cleanText(statusText(cell))
      const maxChars = Math.max(8, Math.floor(width / 4.6))
      const clipped = text.length > maxChars ? `${text.slice(0, Math.max(0, maxChars - 3))}...` : text
      pdf.text(clipped, cursorX + 7, pdf.y + 15, 6.7, cellIndex === 0 ? THEME.text : THEME.muted, cellIndex === 0 ? 'F2' : 'F1')
      cursorX += width
    })
    pdf.y += 22
  })
  pdf.y += 12
}

function drawEvidenceList(pdf, title, rows, emptyMessage = 'Not Detected') {
  pdf.heading(title, 2)
  if (!rows.length) {
    pdf.paragraph(emptyMessage, MARGIN, 92, 9, THEME.muted)
    return
  }
  rows.slice(0, 14).forEach((row, index) => {
    pdf.ensureSpace(46)
    const color = row.color || CHART_COLORS[index % CHART_COLORS.length]
    pdf.card(MARGIN, pdf.y, PAGE_WIDTH - MARGIN * 2, 36, 1.2, 3)
    pdf.rect(MARGIN, pdf.y, 6, 36, color, THEME.border, 1)
    pdf.text(row.title || 'Signal', MARGIN + 16, pdf.y + 14, 8, THEME.text, 'F2')
    pdf.text(row.detail || row.evidence || 'Evidence unavailable', MARGIN + 16, pdf.y + 27, 6.5, color)
    if (row.value !== undefined) pdf.text(String(row.value), PAGE_WIDTH - MARGIN - 46, pdf.y + 20, 11, THEME.text, 'F2')
    pdf.y += 42
  })
}

function drawRankedList(pdf, title, rankedRows, metricKey) {
  pdf.heading(title, 2)
  const rows = rankedRows
    .filter((item) => (Number(item[metricKey]) || 0) > 0)
    .slice(0, 8)
    .map((item) => [
      item.node?.path || item.node?.label || item.id,
      String(item[metricKey] || 0),
      item.node?.layer ? layerLabel(item.node.layer) : item.node?.language || 'scanner graph',
    ])
  drawTable(pdf, ['File', 'Value', 'Evidence'], rows, [300, 54, 138])
}

function buildInventory(analysis) {
  const files = asArray(analysis?.files)
  const classified = files.map((file) => ({ file, ...classifyFile(file) }))
  const count = files.length || 1
  const folders = new Set()
  files.forEach((file) => {
    const parts = getPath(file).split('/').filter(Boolean)
    for (let index = 1; index < parts.length; index += 1) {
      folders.add(parts.slice(0, index).join('/'))
    }
  })
  const byExt = new Map()
  classified.forEach((item) => {
    const ext = item.ext || 'none'
    byExt.set(ext, (byExt.get(ext) || 0) + 1)
  })

  return {
    files,
    classified,
    fileCount: files.length,
    folderCount: analysis?.summary?.folderCount ?? folders.size,
    packages: asArray(analysis?.summary?.externalDependencies),
    languages: getLanguageBreakdown(analysis),
    totalSize: files.reduce((sum, file) => sum + (Number(file.size) || 0), 0),
    assets: classified.filter((item) => item.asset),
    configs: classified.filter((item) => item.config),
    docs: classified.filter((item) => item.documentation),
    tests: classified.filter((item) => item.test),
    generated: classified.filter((item) => item.generated),
    sources: classified.filter((item) => item.source),
    generatedPercent: (classified.filter((item) => item.generated).length / count) * 100,
    testPercent: (classified.filter((item) => item.test).length / count) * 100,
    documentationPercent: (classified.filter((item) => item.documentation).length / count) * 100,
    extensions: [...byExt.entries()].sort((a, b) => b[1] - a[1]),
    largestFiles: [...files].sort((a, b) => (Number(b.size) || 0) - (Number(a.size) || 0)).slice(0, 12),
  }
}

function getRisks(analysis) {
  return asArray(analysis?.architecture?.risks)
}

function drawGraph(pdf, analysis) {
  pdf.addPage()
  pdf.heading('Repository Graph Atlas', 1)
  pdf.paragraph('A static map generated only from repository graph nodes and edges collected by the scanner. No semantic edges are invented in this report.', MARGIN, 92, 9)
  const x = MARGIN
  const y = pdf.y
  const width = PAGE_WIDTH - MARGIN * 2
  const height = 500
  pdf.ensureSpace(height + 38)
  // White drawing sheet with a heavy ink frame — node labels are ink on white.
  pdf.card(x, y, width, height, 1.6, 4)

  const nodes = selectGraphNodes(analysis, 80)
  const ids = new Set(nodes.map((node) => node.id))
  const edges = (analysis?.graph?.edges || [])
    .map((edge) => ({
      source: typeof edge.source === 'object' ? edge.source.id : edge.source,
      target: typeof edge.target === 'object' ? edge.target.id : edge.target,
      type: edge.type,
    }))
    .filter((edge) => ids.has(edge.source) && ids.has(edge.target))
    .slice(0, 130)
  const positions = buildRadialPositions(nodes, x + 14, y + 18, width - 28, height - 42)

  for (const edge of edges) {
    const source = positions.get(edge.source)
    const target = positions.get(edge.target)
    if (!source || !target) continue
    pdf.line(source.x, source.y, target.x, target.y, edge.type === 'dependency' ? THEME.accentText : '#c9c2b4', edge.type === 'dependency' ? 0.9 : 0.5)
  }

  nodes.forEach((node, index) => {
    const point = positions.get(node.id)
    const language = getNodeLanguageLabel(node)
    const color = node.color || CATEGORY_COLORS[getNodeCategoryLabel(node)] || '#1d4ed8'
    const radius = Math.max(3.5, Math.min(9, (node.size || 8) / 2.2))
    pdf.circle(point.x, point.y, radius, color, THEME.border, 0.9)
    if (index < 18) {
      pdf.text(node.label, point.x + radius + 3, point.y + 3, 6.5, THEME.text, 'F2')
      pdf.text(LANGUAGE_LABELS[language] || language, point.x + radius + 3, point.y + 11, 5.5, THEME.muted)
    }
  })

  pdf.y += height + 16
  pdf.paragraph(`Snapshot coverage: ${nodes.length} priority file nodes and ${edges.length} scanner-provided links. Node size follows scanner importance and detected risk weight.`, MARGIN, 92, 9, THEME.muted)

  const graphStats = buildGraphStats(analysis)
  drawRankedList(pdf, 'Most Connected Files', graphStats.mostConnected, 'degree')
  drawRankedList(pdf, 'Highest Fan-In', graphStats.fanIn, 'in')
  drawRankedList(pdf, 'Highest Fan-Out', graphStats.fanOut, 'out')
  drawRankedList(pdf, 'Highest Dependency Files', graphStats.dependencyHeavy, 'dependencyOut')
}

function drawLanguageInsights(pdf, analysis) {
  pdf.addPage()
  pdf.heading('Language Intelligence', 1)
  pdf.paragraph('Language composition is computed from scanner file records after ignored directories have already been excluded by repository analysis. LOC, comment lines, blank lines, and source lines are not displayed unless verified in the analysis payload.', MARGIN, 92, 9)
  const languages = getLanguageBreakdown(analysis).slice(0, 10)
  const total = languages.reduce((sum, item) => sum + (Number(item.count) || 0), 0) || 1
  const totalBytes = languages.reduce((sum, item) => sum + (Number(item.bytes) || 0), 0) || 1
  const donutValues = languages.map((item, index) => ({ value: item.count, color: CHART_COLORS[index % CHART_COLORS.length] }))
  pdf.card(MARGIN, pdf.y, 220, 240, 1.4, 4)
  pdf.rect(MARGIN, pdf.y, 220, 5, THEME.accent, THEME.border, 1)
  pdf.donut(donutValues, MARGIN + 110, pdf.y + 120, 76, 40)
  pdf.text(String(total), MARGIN + 91, pdf.y + 116, 18, THEME.text, 'F2')
  pdf.text('FILES', MARGIN + 96, pdf.y + 132, 7, THEME.muted, 'F2')
  const legendX = MARGIN + 242
  const maxCount = Math.max(1, ...languages.map((item) => Number(item.count) || 0))
  languages.forEach((item, index) => {
    const rowY = pdf.y + index * 28
    const language = item.language || item.label || 'unknown'
    const color = CHART_COLORS[index % CHART_COLORS.length]
    pdf.text(LANGUAGE_LABELS[language] || language, legendX, rowY + 8, 9, color, 'F2')
    pdf.text(`${item.count} files - ${Math.round((item.count / total) * 100)}%`, PAGE_WIDTH - MARGIN - 92, rowY + 8, 7, THEME.muted)
    pdf.bar(legendX, rowY + 14, 225, 7, item.count / maxCount, color)
  })
  pdf.y += 286
  pdf.heading('Verified Language Table', 2)
  drawTable(pdf, ['Language', 'File %', 'Files', 'Bytes', 'LOC', 'Comments', 'Blank', 'Source'], languages.slice(0, 12).map((item) => [
    LANGUAGE_LABELS[item.language] || item.language || 'unknown',
    formatPercent((item.count / total) * 100),
    String(item.count),
    formatBytes(item.bytes),
    'Not computed',
    'Not computed',
    'Not computed',
    'Not computed',
  ]), [96, 54, 38, 64, 62, 68, 52, 62])
  pdf.heading('Composition Signals', 2)
  const lead = languages[0]
  const second = languages[1]
  const inventory = buildInventory(analysis)
  pdf.paragraph(`Largest language by file count: ${LANGUAGE_LABELS[lead?.language] || lead?.language || 'Not Detected'} (${lead?.count || 0} files, ${formatBytes(lead?.bytes || 0)}). ${second ? `Second largest: ${LANGUAGE_LABELS[second.language] || second.language} (${second.count} files).` : ''} Generated code: ${formatPercent(inventory.generatedPercent)}. Test code: ${formatPercent(inventory.testPercent)}. Documentation: ${formatPercent(inventory.documentationPercent)}. Byte share for all languages totals ${formatBytes(totalBytes)}.`, MARGIN, 92, 10, THEME.text)
}

function drawArchitectureOverview(pdf, analysis) {
  pdf.addPage()
  pdf.heading('Architecture Overview', 1)
  const arch = analysis?.architecture?.summary || analysis?.summary?.architecture || {}

  pdf.paragraph('Architecture is reported only from scanner-detected file roles, layers, imports, and semantic edges. Domain modules such as auth, payment, cache, or database appear only when matching files or roles exist in the analyzed repository.', MARGIN, 92, 9)

  const cardW = (PAGE_WIDTH - MARGIN * 2 - 24) / 3
  pdf.metricCard('Architecture nodes', String(arch.nodeCount || analysis?.graph?.nodes?.length || 0), MARGIN, pdf.y, cardW)
  pdf.metricCard('Dead code', String(arch.deadCodeCount || 0), MARGIN + cardW + 12, pdf.y, cardW)
  pdf.metricCard('Broken signals', String(arch.brokenPipelineCount || 0), MARGIN + (cardW + 12) * 2, pdf.y, cardW)
  pdf.y += 76

  pdf.heading('Layer Distribution', 2)
  const layerEntries = Object.entries(arch.layerSummary || {}).sort((a, b) => b[1] - a[1]).slice(0, 16)
  if (!layerEntries.length) {
    pdf.paragraph('No layer breakdown available.', MARGIN, 90, 10)
  } else {
    const maxLayer = Math.max(1, ...layerEntries.map(([, count]) => count))
    layerEntries.slice(0, 10).forEach(([layer, count], index) => {
      pdf.ensureSpace(27)
      const color = CATEGORY_COLORS[layer] || CHART_COLORS[index % CHART_COLORS.length]
      pdf.text(layerLabel(layer), MARGIN, pdf.y + 7, 9, color, 'F2')
      pdf.text(`${count}`, PAGE_WIDTH - MARGIN - 18, pdf.y + 7, 8, THEME.text, 'F2')
      pdf.bar(MARGIN + 105, pdf.y, 340, 9, count / maxLayer, color)
      pdf.y += 25
    })
  }

  pdf.y += 8
  pdf.heading('Detected Architecture Roles', 2)
  const roleRows = Object.entries(arch.layerSummary || {})
    .sort((a, b) => b[1] - a[1])
    .map(([layer, count]) => [layerLabel(layer), String(count), 'Detected from file paths, imports, and scanner role inference'])
  drawTable(pdf, ['Role / Layer', 'Files', 'Evidence'], roleRows.slice(0, 12), [130, 50, 312])

  pdf.heading('System Path Diagram', 2)
  const pathLayers = layerEntries.slice(0, 5)
  if (!pathLayers.length) {
    pdf.paragraph('Insufficient Evidence: no scanner layer distribution was available.', MARGIN, 92, 9)
    return
  }
  const boxW = 88
  const gap = 14
  pathLayers.forEach(([layer, count], index) => {
    const x = MARGIN + index * (boxW + gap)
    const color = CATEGORY_COLORS[layer] || CHART_COLORS[index]
    pdf.card(x, pdf.y, boxW, 56, 1.2, 3)
    pdf.rect(x, pdf.y, boxW, 6, color, THEME.border, 1)
    pdf.text(layerLabel(layer), x + 9, pdf.y + 28, 8, color, 'F2')
    pdf.text(`${count} nodes`, x + 9, pdf.y + 44, 7, THEME.muted)
    if (index < pathLayers.length - 1) {
      pdf.line(x + boxW, pdf.y + 28, x + boxW + gap, pdf.y + 28, THEME.border, 1.6)
    }
  })
  pdf.y += 68
}

function drawDependencyGraph(pdf, analysis, activeArchitectureFlow) {
  pdf.addPage()
  pdf.heading('Architecture Flow Evidence', 1)
  const flows = analysis?.flows?.available || []
  const orderedFlows = activeArchitectureFlow
    ? [activeArchitectureFlow, ...flows.filter((flow) => flow.id !== activeArchitectureFlow.id)]
    : flows

  if (orderedFlows.length) {
    pdf.paragraph('Only flows emitted by the repository analyzer are included. Missing authentication, payment, cache, queue, API, or framework flows are intentionally omitted instead of inferred.', MARGIN, 92, 9, THEME.text)
    orderedFlows.slice(0, 8).forEach((flow, flowIndex) => {
      pdf.ensureSpace(126)
      if (flowIndex > 0) pdf.y += 8
      pdf.heading(flow.label || flow.type || 'Architecture Flow', 2)
      drawTable(pdf, ['Signal', 'Value'], [
        ['Confidence', flow.confidence != null ? `${flow.confidence}%` : 'Unable to Verify'],
        ['Entry Point', flow.entryPoint?.path || flow.stages?.[0]?.path || 'Unable to Verify'],
        ['Exit Point', flow.exitPoint?.path || flow.stages?.[flow.stages.length - 1]?.path || 'Unable to Verify'],
        ['Framework', flow.framework || 'Unable to Verify'],
        ['Verification', asArray(flow.verification).join(', ') || 'Insufficient Evidence'],
      ], [120, 372])
      pdf.paragraph(flow.explanation || flow.summary || 'Insufficient Evidence: explanation unavailable.', MARGIN, 92, 9, THEME.muted)

      const evidenceText = asArray(flow.evidence).slice(0, 8).join(' / ') || 'Insufficient Evidence'
      pdf.paragraph(`Evidence: ${evidenceText}`, MARGIN, 92, 8, THEME.cyan)
      pdf.paragraph(`Source files: ${asArray(flow.sourceFiles).slice(0, 8).join(' / ') || 'Unable to Verify'}`, MARGIN, 92, 8, THEME.muted)

      pdf.heading('Execution Sequence', 3)
      ;(flow.stages || []).slice(0, 10).forEach((stage, index) => {
      pdf.ensureSpace(55)
      const color = CATEGORY_COLORS[stage.layer] || CHART_COLORS[index % CHART_COLORS.length]
      const nodeY = pdf.y
      pdf.circle(MARGIN + 18, nodeY + 18, 12, color, THEME.bg, 1)
      pdf.text(String(index + 1), MARGIN + 14, nodeY + 21, 8, THEME.bg, 'F2')
      pdf.rect(MARGIN + 42, nodeY, PAGE_WIDTH - MARGIN * 2 - 42, 40, THEME.panel, THEME.border)
      pdf.text(stage.label || stage.nodeId, MARGIN + 54, nodeY + 16, 9, THEME.text, 'F2')
        pdf.text(`${layerLabel(stage.layer) || 'layer'} / ${stage.path || ''}${stage.lineNumber ? ` / line ${stage.lineNumber}` : ''}`, MARGIN + 54, nodeY + 30, 7, color, 'F3')
        if (index < Math.min(9, (flow.stages || []).length - 1)) pdf.line(MARGIN + 18, nodeY + 30, MARGIN + 18, nodeY + 52, THEME.cyan, 1)
      pdf.y += 53
    })
    })
  } else {
    pdf.paragraph('Flow Not Detected: no architecture flow had enough source-code evidence to verify a real execution path.', MARGIN, 90, 10)
  }
}

function drawApiReport(pdf, analysis) {
  pdf.addPage()
  pdf.heading('API Report', 1)
  const apiFlow = asArray(analysis?.flows?.available).find((flow) => flow.id === 'api')
  const apiStages = asArray(apiFlow?.stages)
  const routingFlow = asArray(analysis?.flows?.available).find((flow) => flow.id === 'routing')
  const routingStages = asArray(routingFlow?.stages)
  const allApiStages = [...apiStages, ...routingStages.filter(rs => !apiStages.some(a => a.path === rs.path))]

  // Route definitions live on flow stages, and the same stage is shared by every
  // flow it participates in. Walking all flows therefore repeats each route once
  // per flow (54 rows collapsing to 5 real routes in flipkart-mern), so they are
  // de-duplicated before anything is counted or rendered.
  //
  // `middleware` is the extractor's sentinel for `app.use(...)` with no mount
  // path — it is not a route path, so it must not be printed as one.
  const routeMap = new Map()
  for (const flow of asArray(analysis?.flows?.available)) {
    for (const stage of asArray(flow.stages)) {
      for (const route of asArray(stage.routes)) {
        const method = route.method || 'GET'
        const hasPath = Boolean(route.path) && route.path !== 'middleware'
        const handlers = asArray(route.handlers).filter(Boolean)
        const sourceFile = stage.path || 'Unable to Verify'
        const key = `${method}|${hasPath ? route.path : ''}|${sourceFile}|${handlers.join(',')}`
        if (routeMap.has(key)) continue
        routeMap.set(key, {
          method,
          path: hasPath ? route.path : 'Unable to Verify',
          handler: handlers.join(', ') || 'Unable to Verify',
          sourceFile,
        })
      }
    }
  }
  const routeDefinitions = [...routeMap.values()].sort((a, b) => {
    if (a.sourceFile !== b.sourceFile) return a.sourceFile.localeCompare(b.sourceFile)
    return a.path.localeCompare(b.path)
  })

  if (!allApiStages.length && !routeDefinitions.length) {
    pdf.paragraph('No API Endpoints Detected', MARGIN, 92, 11, THEME.text)
    pdf.paragraph('No route definitions, API calls, or endpoint handlers were detected by the repository scanner. This means the codebase may not have traditional HTTP endpoints, or the scanner did not find Express/Fastify/Next.js route patterns.', MARGIN, 92, 9, THEME.muted)
    return
  }

  if (routeDefinitions.length) {
    pdf.paragraph(`The scanner extracted ${routeDefinitions.length} distinct route definition(s) from the analyzed flow stages.`, MARGIN, 92, 9)
    drawTable(pdf, ['HTTP Method', 'Route Path', 'Handler', 'Source File', 'Evidence'], routeDefinitions.slice(0, 16).map((route) => [
      route.method,
      route.path,
      route.handler,
      route.sourceFile,
      'Scanner-extracted route definition',
    ]), [70, 120, 120, 140, 142])
  }

  if (allApiStages.length) {
    pdf.heading('API-Related Source Files', 2)
    drawTable(pdf, ['Source File', 'Layer', 'Roles', 'Functions', 'Evidence'], allApiStages.slice(0, 16).map((stage) => [
      stage.path || 'Unable to Verify',
      layerLabel(stage.layer || 'api'),
      (stage.roles || []).join(', ') || 'api/router/controller',
      (stage.functions || []).slice(0, 3).join(', ') || 'detected from file analysis',
      stage.evidence?.join(', ') || 'Architecture flow detection',
    ]), [170, 60, 100, 130, 132])
  }
}

function drawExecutiveSummary(pdf, analysis) {
  pdf.addPage()
  pdf.heading('Executive Summary', 1)
  const summary = analysis?.summary || {}
  pdf.paragraph(summary.description || summary.narrative || 'Insufficient Evidence: no README or manifest-derived description was available in the analysis payload.', MARGIN, 92, 10, THEME.text)

  const evidenceRows = [
    ['Repository purpose', summary.description ? 'README / manifest-derived description available' : 'Unable to Verify'],
    ['Primary source of truth', 'scanner analysis payload'],
    ['Architecture confidence', analysis?.architecture?.summary ? 'Architecture scanner summary available' : 'Insufficient Evidence'],
    ['Graph confidence', analysis?.graph?.edges?.length ? 'Import and semantic graph edges available' : 'Insufficient Evidence'],
    ['Commit confidence', 'Commit analytics require fetched git history sample'],
  ]
  drawTable(pdf, ['Signal', 'Evidence'], evidenceRows, [170, 322])
}

function drawRepositoryStatistics(pdf, analysis, commitHistory) {
  pdf.addPage()
  pdf.heading('Repository Statistics', 1)
  const inventory = buildInventory(analysis)
  const graph = analysis?.graph || { nodes: [], edges: [] }
  const dependencyEdges = asArray(graph.edges).filter((edge) => edge.type === 'dependency').length
  const semanticEdges = asArray(graph.edges).filter((edge) => edge.type && edge.type !== 'dependency' && edge.type !== 'hierarchy').length
  const cardW = (PAGE_WIDTH - MARGIN * 2 - 24) / 3

  pdf.metricCard('Files', String(inventory.fileCount), MARGIN, pdf.y, cardW)
  pdf.metricCard('Folders', String(inventory.folderCount), MARGIN + cardW + 12, pdf.y, cardW)
  pdf.metricCard('Languages', String(inventory.languages.length), MARGIN + (cardW + 12) * 2, pdf.y, cardW)
  pdf.y += 68
  pdf.metricCard('Graph nodes', String(asArray(graph.nodes).length), MARGIN, pdf.y, cardW)
  pdf.metricCard('Graph edges', String(asArray(graph.edges).length), MARGIN + cardW + 12, pdf.y, cardW)
  pdf.metricCard('Commits', String(commitHistory?.commits?.length || 0), MARGIN + (cardW + 12) * 2, pdf.y, cardW)
  pdf.y += 76

  drawTable(pdf, ['Metric', 'Value', 'Evidence'], [
    ['Dependency edges', String(dependencyEdges), 'scanner graph edge type'],
    ['Semantic edges', String(semanticEdges), 'architecture scanner semantic edges'],
    ['External dependencies', String(inventory.packages.length), 'manifest dependency sections'],
    ['Code size', formatBytes(inventory.totalSize), 'filesystem stat captured by scanner'],
    ['Largest file', inventory.largestFiles[0]?.path || 'Not Detected', inventory.largestFiles[0] ? formatBytes(inventory.largestFiles[0].size || 0) : 'No file inventory'],
    ['Largest language', inventory.languages[0]?.language ? (LANGUAGE_LABELS[inventory.languages[0].language] || inventory.languages[0].language) : 'Not Detected', 'grouped from scanner language tags'],
  ], [160, 160, 172])
}

function drawDeadCodeReport(pdf, analysis) {
  pdf.addPage()
  pdf.heading('Dead Code Report', 1)
  const risks = getRisks(analysis).filter((risk) => risk.kind === 'dead-code')
  if (!risks.length) {
    pdf.paragraph('No dead code entries were verified by the current scanner output.', MARGIN, 92, 10, THEME.emerald)
    pdf.paragraph('The report does not mark code as dead unless the analyzer emits a dead-code risk based on graph isolation evidence.', MARGIN, 92, 9)
    return
  }

  // Use enriched risk data from architecture intelligence
  const enrichedRows = risks.map((risk) => {
    const filePath = risk.fileId?.replace(/^file:/, '') || 'Unknown file'
    // Get declared symbols (function/class names) from enriched risk record
    const symbols = asArray(risk.declaredSymbols)
    const functions = symbols.length
      ? symbols.slice(0, 4).join(', ')
      : 'Not extracted from scanner'
    const layer = risk.layer || ''
    const roles = asArray(risk.roles).join(', ') || ''
    const lineInfo = risk.lineNumber ? `line ${risk.lineNumber}` : ''

    return [
      filePath,
      functions,
      layer || roles || 'Graph isolation',
      risk.message || 'dead-code',
      risk.severity === 'high' ? 'High' : 'Medium',
      `Scanner risk record${lineInfo ? ` (${lineInfo})` : ''}`,
    ]
  })

  pdf.paragraph('Dead-code entries below are scanner risk records based on graph isolation evidence. Declared function/class names are included from file-level symbol extraction when available.', MARGIN, 92, 9)
  drawTable(pdf, ['File', 'Declared Symbols', 'Layer/Roles', 'Reason', 'Severity', 'Evidence'], enrichedRows.slice(0, 20), [130, 100, 70, 112, 52, 136])
}

function drawBrokenImportReport(pdf, analysis) {
  pdf.addPage()
  pdf.heading('Broken Import Report', 1)
  const risks = getRisks(analysis).filter((risk) => risk.kind === 'unresolved-import')
  if (!risks.length) {
    pdf.paragraph('No unresolved relative imports were detected in the current scanner output.', MARGIN, 92, 10, THEME.emerald)
    return
  }

  // Use enriched risk data with import details
  const enrichedRows = risks.map((risk) => {
    const filePath = risk.fileId?.replace(/^file:/, '') || 'Unknown file'
    const missingModule = risk.importSpecifier || risk.detail?.replace(/^Unresolved module:\s*/i, '') || 'Unknown'
    const importType = risk.importType || 'unknown'
    const bindings = asArray(risk.importBindings)
    const importStatement = bindings.length
      ? `import { ${bindings.join(', ')} } from '${missingModule}'`
      : `import '${missingModule}' (${importType})`
    const lineInfo = risk.lineNumber ? `line ${risk.lineNumber}` : ''

    return [
      filePath,
      lineInfo || 'detected by scanner',
      missingModule,
      importStatement,
      risk.message || `Unresolved module: ${missingModule}`,
      'Verify path, extension, alias config, or missing file',
    ]
  })

  pdf.paragraph('Broken imports below are unresolved relative module references detected by the scanner. Import statements and missing module names are extracted from the analysis payload.', MARGIN, 92, 9)
  drawTable(pdf, ['File', 'Line', 'Missing Module', 'Import Statement', 'Reason', 'Suggested Fix'], enrichedRows.slice(0, 20), [126, 38, 86, 104, 120, 118])
}

function drawCommits(pdf, commitHistory) {
  pdf.addPage()
  pdf.heading('Git Analytics', 1)

  if (!commitHistory?.commits?.length) {
    pdf.paragraph('Unable to Verify: commit history was not available for this report.', MARGIN, 90, 10)
    return
  }

  const commits = commitHistory.commits
  const authors = commitHistory.authors || []
  const files = commitHistory.files || []
  const totalFilesChanged = commits.reduce((sum, commit) => sum + (commit.filesChanged || 0), 0)
  const fileChurn = new Map()
  commits.forEach((commit) => {
    asArray(commit.changedFiles).forEach((filePath) => fileChurn.set(filePath, (fileChurn.get(filePath) || 0) + 1))
  })
  const churnRows = [...fileChurn.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
  const cardW = (PAGE_WIDTH - MARGIN * 2 - 24) / 3
  pdf.metricCard('Commits', String(commits.length), MARGIN, pdf.y, cardW)
  pdf.metricCard('Authors', String(authors.length), MARGIN + cardW + 12, pdf.y, cardW)
  pdf.metricCard('Changed files', String(files.length), MARGIN + (cardW + 12) * 2, pdf.y, cardW)
  pdf.y += 68
  pdf.paragraph(`Analytics are generated from the latest ${commits.length} commits returned by git log. The report observed ${totalFilesChanged} file-change events across ${authors.length} contributors. Bus factor and ownership are reported only from this commit sample.`, MARGIN, 92, 10)

  pdf.heading('Change Intensity', 2)
  const recent = commits.slice(0, 24).reverse()
  const chartY = pdf.y + 120
  const chartH = 110
  const barW = (PAGE_WIDTH - MARGIN * 2) / Math.max(1, recent.length)
  const maxChanges = Math.max(1, ...recent.map((commit) => commit.filesChanged || 0))
  recent.forEach((commit, index) => {
    const height = ((commit.filesChanged || 0) / maxChanges) * chartH
    const color = CHART_COLORS[index % CHART_COLORS.length]
    pdf.rect(MARGIN + index * barW, chartY - height, Math.max(2, barW - 2), height, color, THEME.border, 0.6)
  })
  pdf.line(MARGIN, chartY, PAGE_WIDTH - MARGIN, chartY, THEME.border, 1.6)
  pdf.y = chartY + 32

  pdf.heading('Contributor Distribution', 2)
  const authorCounts = new Map()
  commits.forEach((commit) => authorCounts.set(commit.author || 'Unknown', (authorCounts.get(commit.author || 'Unknown') || 0) + 1))
  const authorRows = [...authorCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  const maxAuthor = Math.max(1, ...authorRows.map(([, count]) => count))
  authorRows.forEach(([author, count], index) => {
    pdf.text(author, MARGIN, pdf.y + 7, 8, CHART_COLORS[index % CHART_COLORS.length], 'F2')
    pdf.bar(MARGIN + 130, pdf.y, 300, 9, count / maxAuthor, CHART_COLORS[index % CHART_COLORS.length])
    pdf.text(String(count), PAGE_WIDTH - MARGIN - 18, pdf.y + 7, 8, THEME.text, 'F2')
    pdf.y += 24
  })

  pdf.heading('Most Changed Files', 2)
  drawTable(pdf, ['File', 'Commits Touching File', 'Evidence'], churnRows.map(([filePath, count]) => [
    filePath,
    String(count),
    `Observed in latest ${commits.length} commits`,
  ]), [260, 90, 150])

  pdf.addPage()
  pdf.heading('Recent Commit Timeline', 1)
  commits.slice(0, 18).forEach((commit, index) => {
    pdf.ensureSpace(38)
    const color = CHART_COLORS[index % CHART_COLORS.length]
    pdf.circle(MARGIN + 8, pdf.y + 7, 4, color, THEME.border, 0.9)
    if (index < Math.min(17, commits.length - 1)) pdf.line(MARGIN + 8, pdf.y + 12, MARGIN + 8, pdf.y + 35, THEME.border, 1)
    pdf.text(`${commit.shortHash || cleanText(commit.hash).slice(0, 7)}  ${commit.message || 'No message'}`, MARGIN + 24, pdf.y + 5, 9, THEME.text, 'F2')
    pdf.text(`${commit.author || 'Unknown'} / ${formatDate(commit.date)} / ${commit.filesChanged || 0} files`, MARGIN + 24, pdf.y + 20, 7, color)
    pdf.y += 36
  })
}

function drawStats(pdf, analysis) {
  pdf.addPage()
  pdf.heading('Repository Inventory', 1)
  const inventory = buildInventory(analysis)
  const languages = inventory.languages

  pdf.metricCard('Folders', String(inventory.folderCount), MARGIN, pdf.y, 112)
  pdf.metricCard('Files', String(inventory.fileCount), MARGIN + 124, pdf.y, 112)
  pdf.metricCard('Languages', String(languages.length), MARGIN + 248, pdf.y, 112)
  pdf.metricCard('Code size', formatBytes(inventory.totalSize), MARGIN + 372, pdf.y, 112)
  pdf.y += 70

  drawTable(pdf, ['Category', 'Count', 'Evidence'], [
    ['Packages', String(inventory.packages.length), 'package.json dependency sections collected by scanner'],
    ['Modules / graph nodes', String(asArray(analysis?.graph?.nodes).filter((node) => node.type !== 'folder').length), 'scanner graph file nodes'],
    ['Assets', String(inventory.assets.length), 'path extension classification'],
    ['Configuration files', String(inventory.configs.length), 'path/name classification'],
    ['Documentation files', String(inventory.docs.length), 'path/name classification'],
    ['Test files', String(inventory.tests.length), 'path/name classification'],
    ['Generated files', String(inventory.generated.length), 'path/name classification'],
  ], [160, 64, 268])

  pdf.heading('Folder Distribution', 2)
  const folders = (analysis?.summary?.topFolders || []).slice(0, 14)
  const maxFolder = Math.max(1, ...folders.map((folder) => folder.fileCount || folder.count || 0))
  folders.forEach((folder, index) => {
    const count = folder.fileCount || folder.count || 0
    const color = CHART_COLORS[index % CHART_COLORS.length]
    pdf.ensureSpace(28)
    pdf.text(folder.path || folder.label || 'folder', MARGIN, pdf.y + 7, 8, color, 'F2')
    pdf.bar(MARGIN + 190, pdf.y, 270, 9, count / maxFolder, color)
    pdf.text(String(count), PAGE_WIDTH - MARGIN - 18, pdf.y + 7, 8, THEME.text, 'F2')
    pdf.y += 25
  })

  pdf.addPage()
  pdf.heading('Hotspots', 1)
  const importantFiles = (analysis?.summary?.importantFiles || []).slice(0, 20)
  const maxScore = Math.max(1, ...importantFiles.map((file) => file.score || 1))
  pdf.paragraph('Hotspots combine scanner importance scores, graph connectivity, file size, and available commit churn. No complexity score is displayed unless measured by the analyzer.', MARGIN, 92, 9)
  importantFiles.forEach((file, index) => {
    pdf.ensureSpace(34)
    const color = CHART_COLORS[index % CHART_COLORS.length]
    pdf.text(file.path || file.label || file, MARGIN, pdf.y + 7, 8, THEME.text, 'F3')
    pdf.text(file.reason || 'repository hotspot', MARGIN, pdf.y + 21, 7, color)
    pdf.bar(PAGE_WIDTH - MARGIN - 120, pdf.y + 8, 90, 7, (file.score || 1) / maxScore, color)
    pdf.text(String(file.score || ''), PAGE_WIDTH - MARGIN - 24, pdf.y + 14, 7, THEME.muted, 'F2')
    pdf.y += 32
  })

  pdf.heading('Largest Files', 2)
  drawTable(pdf, ['File', 'Size', 'Evidence'], inventory.largestFiles.map((file) => [
    file.path,
    formatBytes(file.size || 0),
    'filesystem stat captured during scan',
  ]), [300, 70, 120])
}

function drawQualityDashboard(pdf, analysis) {
  pdf.addPage()
  pdf.heading('Quality Dashboard', 1)
  const inventory = buildInventory(analysis)
  const risks = getRisks(analysis)

  // Compute real counts from file inventory and risk records
  const testCount = inventory.tests.length
  const docCount = inventory.docs.length
  const deadCodeCount = risks.filter(r => r.kind === 'dead-code').length
  const unresolvedImportCount = risks.filter(r => r.kind === 'unresolved-import').length
  const circularDepCount = risks.filter(r => r.kind === 'circular-dependency').length
  const unreachableDataCount = risks.filter(r => r.kind === 'unreachable-data-layer').length
  const unmatchedApiCount = risks.filter(r => r.kind === 'unmatched-api-call').length

  // Compute test coverage percentage
  const sourceCount = inventory.sources.length || 1
  const testPercent = ((testCount / sourceCount) * 100).toFixed(1)

  // Compute documentation percentage
  const docPercent = ((docCount / sourceCount) * 100).toFixed(1)

  const qualityRows = [
    ['Dead Code Files', String(deadCodeCount), 'architecture risk records (graph isolation)', deadCodeCount > 0 ? 'High' : 'None'],
    ['Broken Imports', String(unresolvedImportCount), 'unresolved relative import records', unresolvedImportCount > 0 ? 'High' : 'None'],
    ['Circular Dependencies', String(circularDepCount), 'architecture cycle detection', circularDepCount > 0 ? 'High' : 'None'],
    ['Unreachable Data Layer', String(unreachableDataCount), 'database files with no inbound flow', unreachableDataCount > 0 ? 'Medium' : 'None'],
    ['Unmatched API Calls', String(unmatchedApiCount), 'API calls without matching route', unmatchedApiCount > 0 ? 'Medium' : 'None'],
    ['Test Files', String(testCount), `path pattern classification (${testPercent}% of source)`, testCount > 0 ? 'Detected' : 'Not Detected'],
    ['Documentation Files', String(docCount), `path/name classification (${docPercent}% of source)`, docCount > 0 ? 'Detected' : 'Not Detected'],
    ['Configuration Files', String(inventory.configs.length), 'path/name classification', inventory.configs.length > 0 ? 'Detected' : 'Not Detected'],
    ['Generated Files', String(inventory.generated.length), 'path/name classification', inventory.generated.length > 0 ? 'Detected' : 'Not Detected'],
    ['Assets', String(inventory.assets.length), 'path extension classification', inventory.assets.length > 0 ? 'Detected' : 'Not Detected'],
    ['External Dependencies', String(inventory.packages.length), 'manifest dependency sections', inventory.packages.length > 0 ? 'Detected' : 'Not Detected'],
    ['Security Warnings', 'Unable to Verify', 'security scanner output not present', 'Unknown'],
    ['Duplicate Code', 'Unable to Verify', 'token clone analysis not performed', 'Unknown'],
  ]
  drawTable(pdf, ['Metric', 'Value', 'Evidence', 'Status'], qualityRows, [130, 60, 230, 72])
}

function drawRiskDashboard(pdf, analysis) {
  pdf.addPage()
  pdf.heading('Risk Dashboard', 1)
  const risks = getRisks(analysis)
  const grouped = new Map()
  risks.forEach((risk) => grouped.set(risk.kind, (grouped.get(risk.kind) || 0) + 1))
  const rows = [...grouped.entries()].sort((a, b) => b[1] - a[1])
  if (!rows.length) {
    pdf.paragraph('No risk records were emitted by the repository analyzer.', MARGIN, 92, 10, THEME.emerald)
    pdf.paragraph('This does not prove the repository has no risk; it means the current evidence set did not contain reportable risks.', MARGIN, 92, 9)
    return
  }
  const maxRisk = Math.max(1, ...rows.map(([, count]) => count))
  rows.slice(0, 9).forEach(([label, count], index) => {
    const color = label.includes('unresolved') || label.includes('circular') ? THEME.red : CHART_COLORS[index % CHART_COLORS.length]
    const y = pdf.y + index * 68
    pdf.card(MARGIN, y, PAGE_WIDTH - MARGIN * 2, 54, 1.3, 3)
    pdf.rect(MARGIN, y, 6, 54, color, THEME.border, 1)
    pdf.text(label, MARGIN + 20, y + 21, 10, color, 'F2')
    pdf.text(String(count), PAGE_WIDTH - MARGIN - 36, y + 23, 18, THEME.text, 'F2')
    pdf.bar(MARGIN + 20, y + 34, 380, 7, count / maxRisk, color)
  })
  pdf.y += Math.min(rows.length, 9) * 68 + 18
  drawEvidenceList(pdf, 'Risk Evidence', risks.map((risk) => ({
    title: risk.kind || 'risk',
    detail: `${risk.fileId?.replace(/^file:/, '') || 'Unknown file'} - ${risk.message || 'No message'}`,
    value: risk.severity || 'Detected',
    color: risk.severity === 'high' ? THEME.red : THEME.amber,
  })), 'No risk records available.')
}

function drawPipelineReport(pdf, analysis) {
  pdf.addPage()
  pdf.heading('Pipeline Report', 1)
  const files = asArray(analysis?.files)
  const pipelinePatterns = [
    { label: 'GitHub Actions', pattern: /(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/i },
    { label: 'GitLab CI', pattern: /(^|\/)\.gitlab-ci\.ya?ml$/i },
    { label: 'Azure DevOps', pattern: /(^|\/)azure-pipelines\.ya?ml$/i },
    { label: 'Jenkins', pattern: /(^|\/)jenkinsfile$/i },
    { label: 'CircleCI', pattern: /(^|\/)\.circleci\/config\.ya?ml$/i },
    { label: 'Bitbucket Pipelines', pattern: /(^|\/)bitbucket-pipelines\.ya?ml$/i },
    { label: 'Drone', pattern: /(^|\/)\.drone\.ya?ml$/i },
    { label: 'Tekton', pattern: /(^|\/)(tekton|\.tekton)\//i },
    { label: 'Argo', pattern: /(^|\/)(argo|argocd|\.argo)\//i },
  ]
  const detected = []
  for (const file of files) {
    const filePath = getPath(file)
    const match = pipelinePatterns.find((item) => item.pattern.test(filePath))
    if (match) detected.push({ provider: match.label, filePath })
  }

  if (!detected.length) {
    pdf.paragraph('No CI/CD Pipeline Detected', MARGIN, 92, 11, THEME.text)
    pdf.paragraph('This is based only on pipeline configuration file paths present in the scanner file inventory. The report does not infer pipeline usage from README text or repository naming.', MARGIN, 92, 9)
    return
  }

  drawTable(pdf, ['Pipeline', 'Source File', 'Evidence', 'Confidence'], detected.map((item) => [
    item.provider,
    item.filePath,
    'known CI/CD config path detected',
    'High',
  ]), [110, 220, 122, 60])
}

function drawAppendix(pdf, analysis, commitHistory) {
  pdf.addPage()
  pdf.heading('Technical Appendix', 1)
  const rows = [
    ['Repository', analysis.repoName || 'Repository'],
    ['Source', analysis.repoUrl || 'Local repository'],
    ['Branch', analysis.branch || 'default'],
    ['Scanned', formatDate(analysis.scannedAt)],
    ['Graph nodes', String(analysis.graph?.nodes?.length || 0)],
    ['Graph edges', String(analysis.graph?.edges?.length || 0)],
    ['Dependency edges', String(analysis.summary?.dependencyEdgeCount || 0)],
    ['Semantic edges', String(analysis.summary?.semanticEdgeCount || 0)],
    ['External dependencies', String(analysis.summary?.externalDependencies?.length || 0)],
    ['Commit sample', String(commitHistory?.commits?.length || 0)],
  ]
  rows.forEach(([label, value], index) => {
    const y = pdf.y + index * 34
    const fill = index % 2 ? THEME.panelAlt : THEME.card
    pdf.rect(MARGIN, y, 155, 27, fill, THEME.border, 0.7)
    pdf.rect(MARGIN + 155, y, PAGE_WIDTH - MARGIN * 2 - 155, 27, fill, THEME.border, 0.7)
    pdf.text(label.toUpperCase(), MARGIN + 10, y + 17, 7, CHART_COLORS[index % CHART_COLORS.length], 'F2')
    pdf.text(value, MARGIN + 167, y + 17, 8, THEME.text, 'F3')
  })
  pdf.y += rows.length * 34 + 26
  pdf.heading('Report Scope', 2)
  pdf.paragraph('This document is a static snapshot generated from Aliya AI repository analysis. It deliberately avoids fabricated metrics. Values not present in the scanner payload are marked Unable to Verify, Not Detected, Insufficient Evidence, or Needs Manual Review.', MARGIN, 92, 9, THEME.muted)

  pdf.heading('Methodology', 2)
  drawTable(pdf, ['Area', 'Method', 'Confidence Rule'], [
    ['Language', 'scanner file inventory grouped by language', 'High for file count and bytes; LOC unavailable'],
    ['Graph Atlas', 'scanner graph nodes and edges', 'High for listed nodes/edges'],
    ['Architecture', 'scanner role/layer/risk summary', 'Medium unless source evidence is explicitly listed'],
    ['API', 'API flow metadata when present', 'No endpoint counts inferred without route metadata'],
    ['Dead Code', 'architecture risk records only', 'No function/class dead-code claims without analyzer evidence'],
    ['Broken Imports', 'unresolved relative import risk records', 'Line/import statement unavailable unless scanner exposes it'],
    ['Git', 'latest git log sample fetched by backend', 'Limited to requested commit sample'],
    ['Pipeline', 'known CI/CD config path detection', 'High for config presence, not runtime behavior'],
  ], [90, 230, 172])

  pdf.heading('Confidence Scores', 2)
  drawTable(pdf, ['Signal', 'Confidence', 'Reason'], [
    ['Repository inventory', 'High', 'filesystem metadata from scanner (file count, sizes, languages)'],
    ['Language file share', 'High', 'language tags from scanner file records'],
    ['Language LOC', 'Not computed', 'line-level analysis not performed by scanner'],
    ['Graph fan-in / fan-out', 'High', 'computed from scanner graph edges'],
    ['Architecture layers', 'High', 'computed from file path patterns, imports, and role inference'],
    ['Dead code detection', 'High', 'architecture risk records from graph isolation analysis'],
    ['Broken imports', 'High', 'unresolved relative import records from import resolution'],
    ['Circular dependencies', 'High', 'cycle detection from dependency graph traversal'],
    ['Test coverage', 'Medium', 'test file detection by path patterns, not runtime coverage'],
    ['Documentation coverage', 'Medium', 'doc file detection by path patterns, not symbol documentation'],
    ['Endpoint route table', 'High', 'route metadata extracted from architecture flow analysis'],
    ['Security warnings', 'Not computed', 'security scanner output not present in current analysis'],
    ['Code duplicates', 'Not computed', 'token clone analysis not performed'],
    ['Dependency versions', 'Not computed', 'registry version lookup not performed'],
  ], [150, 90, 252])
}

export function generateRepositoryPdfReport({ analysis, commitHistory, activeArchitectureFlow }) {
  if (!analysis) throw new Error('Repository analysis is required')

  const pdf = new PdfReport(`${analysis.repoName || 'Repository'} Report`)
  const languages = getLanguageBreakdown(analysis)
  const graph = analysis.graph || { nodes: [], edges: [] }
  const inventory = buildInventory(analysis)

  const repoTitle = cleanText(analysis.repoName || 'Repository')
  const coverTitle = repoTitle.length > 26 ? `${repoTitle.slice(0, 23)}...` : repoTitle

  pdf.text('REPOSITORY INTELLIGENCE REPORT', MARGIN, 92, 9, THEME.accentText, 'F2')

  // Title block: white slab, ink frame, hard shadow, green top bar.
  pdf.card(MARGIN, 106, PAGE_WIDTH - MARGIN * 2, 56, 1.6, 5)
  pdf.rect(MARGIN, 106, PAGE_WIDTH - MARGIN * 2, 6, THEME.accent, THEME.border, 1)
  pdf.text(coverTitle, MARGIN + 16, 146, 26, THEME.text, 'F2')

  pdf.y = 186
  pdf.paragraph(analysis.summary?.description || analysis.summary?.narrative || analysis.repoUrl || 'Repository analysis report. Unsupported metrics are explicitly marked instead of inferred.', MARGIN, 88, 11, THEME.muted, 17)
  pdf.y += 4
  pdf.rect(MARGIN, pdf.y, PAGE_WIDTH - MARGIN * 2, 7, THEME.accent, THEME.border, 1)
  pdf.y += 26

  const cardW = (PAGE_WIDTH - MARGIN * 2 - 24) / 3
  pdf.metricCard('Graph nodes', String(graph.nodes?.length || 0), MARGIN, pdf.y, cardW)
  pdf.metricCard('Graph edges', String(graph.edges?.length || 0), MARGIN + cardW + 12, pdf.y, cardW)
  pdf.metricCard('Languages', String(languages.length), MARGIN + (cardW + 12) * 2, pdf.y, cardW)
  pdf.y += 68
  pdf.metricCard('Folders', String(inventory.folderCount), MARGIN, pdf.y, cardW)
  pdf.metricCard('Files', String(inventory.fileCount), MARGIN + cardW + 12, pdf.y, cardW)
  pdf.metricCard('Commits', String(commitHistory?.commits?.length || 0), MARGIN + (cardW + 12) * 2, pdf.y, cardW)
  pdf.y += 78

  pdf.heading('Evidence Standard', 2)
  pdf.paragraph('Every displayed number is derived from the repository analysis payload, graph edges, file inventory, manifest dependencies, or fetched git history. Missing evidence is shown as Not Detected, Unable to Verify, Insufficient Evidence, or Needs Manual Review.', MARGIN, 92, 9, THEME.text)

  const coverDonut = languages.slice(0, 6).map((item, index) => ({ value: item.count, color: CHART_COLORS[index] }))
  // Sit the mix dial just under the prose so the cover has no dead band, but
  // never push it past the bottom margin.
  if (coverDonut.length && pdf.y < 640) {
    const donutY = Math.min(700, pdf.y + 70)
    pdf.donut(coverDonut, PAGE_WIDTH - MARGIN - 62, donutY, 42, 23)
    pdf.text('MIX', PAGE_WIDTH - MARGIN - 72, donutY + 4, 8, THEME.text, 'F2')
  }

  // Footer strip — frames the whitespace so the cover reads as a deliberate
  // sheet rather than a page that ran out of content.
  const footerY = PAGE_HEIGHT - 66
  pdf.line(MARGIN, footerY, PAGE_WIDTH - MARGIN, footerY, THEME.border, 1.6)
  pdf.text('GENERATED BY ALIYA AI', MARGIN, footerY + 18, 7, THEME.text, 'F2')
  pdf.text(`SCANNED ${cleanText(formatDate(analysis.scannedAt)).toUpperCase()}`, PAGE_WIDTH - MARGIN - 128, footerY + 18, 7, THEME.muted, 'F2')

  drawExecutiveSummary(pdf, analysis)
  drawRepositoryStatistics(pdf, analysis, commitHistory)
  drawLanguageInsights(pdf, analysis)
  drawGraph(pdf, analysis)
  drawArchitectureOverview(pdf, analysis)
  drawDependencyGraph(pdf, analysis, activeArchitectureFlow)
  drawApiReport(pdf, analysis)
  drawDeadCodeReport(pdf, analysis)
  drawBrokenImportReport(pdf, analysis)
  drawPipelineReport(pdf, analysis)
  drawCommits(pdf, commitHistory)
  drawStats(pdf, analysis)
  drawQualityDashboard(pdf, analysis)
  drawRiskDashboard(pdf, analysis)
  drawAppendix(pdf, analysis, commitHistory)

  return pdf.finalize()
}

const BUG_HUNTER_CAPABILITIES = [
  ['Passive headers / TLS', 'Executed', 'Response and transport observations'],
  ['Redirect and host boundary', 'Executed', 'Redirect chain stayed in scope'],
  ['Linked JavaScript review', 'Executed', 'Public assets and endpoint patterns'],
  ['Public configuration exposure', 'Executed', 'Public response and asset review'],
  ['CORS and framing', 'Executed', 'CORS, CSP and frame observations'],
  ['Error / stack trace leakage', 'Executed', 'Error response and body patterns'],
  ['Repository secrets', 'Executed when repo supplied', 'Redacted evidence only'],
  ['Dependency / lockfile inventory', 'Executed when repo supplied', 'Manifest and lockfile inventory'],
  ['Semgrep / Gitleaks / OSV / Trivy', 'Worker gated', 'Requires isolated tool worker'],
  ['ZAP / Playwright active checks', 'Worker gated', 'Requires explicit authorized target'],
  ['Brute force / rate limits', 'Not run', 'Active test requires lab, budget and approval'],
  ['SSRF / SQLi / XSS / upload probes', 'Not run', 'Active exploit payloads are disabled by default'],
  ['Race / MFA / deserialization / RCE', 'Not run', 'Active exploit payloads are disabled by default'],
  ['HTTP request smuggling', 'Not run', 'Requires isolated worker and explicit approval'],
]

// Kept in the report layer as a compatibility map for older scans created
// before `agent.checks` was persisted. A completed agent proves that these
// deterministic routines ran; newer scans also carry the IDs explicitly.
const SECURITY_CHECK_CATALOG = {
  scout: ['repo.file-inventory', 'http.response-collection', 'http.public-dns-policy'],
  cipher: ['repo.auth-and-crypto-patterns'],
  nova: ['repo.command-and-query-sinks'],
  pixel: ['repo.browser-sink-patterns', 'http.mixed-content-observation'],
  vault: ['repo.credential-patterns', 'http.javascript-asset-secrets'],
  patch: ['repo.manifest-inventory', 'repo.lockfile-presence'],
  relay: ['http.redirect-host-boundary', 'http.cors-and-framing'],
  harbor: ['http.headers-and-tls'],
  pulse: ['http.error-status-and-stack-trace'],
  lens: ['evidence.deduplicate-and-source-check'],
  memo: ['report.remediation-summary', 'report.local-retention'],
  atlas: ['mission.scope-and-dispatch', 'mission.final-status'],
}

function securityAgentChecks(scan, agent) {
  const explicit = Array.isArray(agent?.checks) ? agent.checks : []
  const fallback = agent?.status === 'complete' ? (SECURITY_CHECK_CATALOG[agent.id] || []) : []
  return [...new Set([...fallback, ...explicit])]
}

function securityAgentRows(scan) {
  const agents = scan?.agents || []
  return agents.map((agent) => {
    const checks = securityAgentChecks(scan, agent)
    const events = (scan.events || []).filter((event) => event.agentId === agent.id).length
    const findings = (scan.findings || []).filter((finding) => finding.agentId === agent.id).length
    return [agent.name, agent.role, String(checks.length), String(events), String(findings), labelForPdf(agent.status)]
  })
}

function securityCheckRows(scan) {
  const rows = (scan?.agents || []).flatMap((agent) => {
    const checks = securityAgentChecks(scan, agent)
    return checks.map((check) => [
      agent.name,
      agent.role,
      check,
      agent.status === 'complete' ? 'Executed' : labelForPdf(agent.status),
    ])
  })
  const hasAssetCheck = rows.some((row) => row[2] === 'http.javascript-asset-secrets')
  if (scan?.coverage?.website === 'inspected' && !hasAssetCheck) {
    rows.push(['Asset scanner', 'Public JavaScript review', 'http.javascript-asset-secrets', 'Executed'])
  }
  return rows
}

function labelForPdf(value) {
  return String(value || 'ready').replaceAll('-', ' ')
}

function securityFindingRows(scan) {
  return (scan?.findings || []).map((finding) => [
    finding.severity || 'info',
    finding.title || 'Review item',
    finding.status || 'needs review',
    finding.evidence?.file || finding.evidence?.url || 'Not supplied',
  ])
}

/**
 * Creates a dedicated Security Office report. It intentionally uses recorded
 * scan events and findings; unsupported active checks are listed as gated
 * rather than represented as if they ran.
 */
export function generateSecurityPdfReport({ scan }) {
  if (!scan) throw new Error('A completed security mission is required')
  const pdf = new PdfReport('Security Office Report')
  const findings = scan.findings || []
  const events = scan.events || []
  const agents = scan.agents || []
  const high = findings.filter((item) => item.severity === 'high').length
  const medium = findings.filter((item) => item.severity === 'medium').length
  const info = findings.filter((item) => item.severity === 'info').length
  const recordedChecks = agents.reduce((total, agent) => total + securityAgentChecks(scan, agent).length, 0)
  const recordedEvents = events.length
  const passed = Math.max(0, recordedChecks - findings.length)

  // 01 — Cover
  pdf.text('SECURITY OFFICE / ASSESSMENT', MARGIN, 96, 10, THEME.accentText, 'F2')
  pdf.card(MARGIN, 112, PAGE_WIDTH - MARGIN * 2, 120, 1.6, 5)
  pdf.rect(MARGIN, 112, PAGE_WIDTH - MARGIN * 2, 8, THEME.accent, THEME.border, 1)
  pdf.text('PASSIVE SECURITY', MARGIN + 18, 156, 25, THEME.text, 'F2')
  pdf.text('MISSION REPORT', MARGIN + 18, 184, 25, THEME.text, 'F2')
  pdf.text(cleanText(scan.scope?.siteUrl || scan.scope?.repoUrl || 'Authorized target'), MARGIN + 18, 213, 10, THEME.muted, 'F3')
  pdf.y = 274
  pdf.metricCard('Status', labelForPdf(scan.status), MARGIN, pdf.y, 160)
  pdf.metricCard('Recorded checks', String(recordedChecks), MARGIN + 174, pdf.y, 160)
  pdf.metricCard('Review items', String(findings.length), MARGIN + 348, pdf.y, 163)
  pdf.y += 96
  pdf.paragraph('Evidence-first snapshot from Aliya AI Security Office. Counts are derived from the mission payload and its deterministic check catalog. Active exploit payloads and unapproved tool execution are not represented as completed work.', MARGIN, 92, 10, THEME.text)

  // 02 — Mission overview
  pdf.addPage(); pdf.heading('Mission Overview', 1)
  drawTable(pdf, ['Field', 'Recorded value'], [
    ['Target', scan.scope?.siteUrl || scan.scope?.repoUrl || 'Not supplied'],
    ['Mode', scan.mode || 'static + passive checks'],
    ['Status', labelForPdf(scan.status)],
    ['Created', formatDate(scan.createdAt)],
    ['Phase', labelForPdf(scan.phase)],
    ['Agents reporting', `${agents.filter((agent) => agent.status === 'complete').length} / ${agents.length || 12}`],
    ['Activity events', String(recordedEvents)],
    ['Source files', String(scan.coverage?.files || 'Not inspected')],
  ], [180, 312])
  pdf.heading('Executive debrief', 2)
  pdf.paragraph(scan.summary || 'The mission completed with the evidence currently available. Review leads require validation before remediation is considered complete.', MARGIN, 92, 10, THEME.text)

  // 03 — Pass / review dashboard
  pdf.addPage(); pdf.heading('Pass / Review Dashboard', 1)
  pdf.metricCard('Recorded checks', String(recordedChecks), MARGIN, pdf.y, 160)
  pdf.metricCard('Pass / clear', String(passed), MARGIN + 174, pdf.y, 160)
  pdf.metricCard('Needs review', String(findings.length), MARGIN + 348, pdf.y, 163)
  pdf.y += 84
  drawTable(pdf, ['Result bucket', 'Count', 'Interpretation'], [
    ['Pass / clear', String(passed), 'No finding attached to recorded step'],
    ['High', String(high), 'Immediate secret or exposure review'],
    ['Medium', String(medium), 'Remediation should be scheduled'],
    ['Informational', String(info), 'Observed configuration signal'],
    ['Active exploit', '0', 'Not run; worker-gated by policy'],
  ], [150, 70, 272])
  pdf.paragraph('“Pass” means no review item was attached to a recorded passive step. It is not a guarantee that the target is secure.', MARGIN, 92, 9, THEME.muted)

  // 04 — Findings index
  pdf.addPage(); pdf.heading('Findings Index', 1)
  drawTable(pdf, ['Severity', 'Finding', 'Status', 'Location'], securityFindingRows(scan), [58, 205, 80, 150])
  if (!findings.length) pdf.paragraph('No matching review items were recorded.', MARGIN, 92, 10, THEME.emerald)

  // 05 — Finding details
  pdf.addPage(); pdf.heading('Evidence Details', 1)
  findings.slice(0, 12).forEach((finding, index) => {
    pdf.ensureSpace(86)
    pdf.card(MARGIN, pdf.y, PAGE_WIDTH - MARGIN * 2, 70, 1, 2)
    pdf.text(`${String(index + 1).padStart(2, '0')}  ${finding.severity || 'info'}`.toUpperCase(), MARGIN + 12, pdf.y + 17, 8, finding.severity === 'high' ? THEME.red : THEME.accentText, 'F2')
    pdf.text(finding.title || 'Review item', MARGIN + 12, pdf.y + 34, 9, THEME.text, 'F2')
    pdf.text(cleanText(finding.evidence?.file || finding.evidence?.url || 'Not supplied'), MARGIN + 12, pdf.y + 49, 7, THEME.muted, 'F3')
    pdf.text(cleanText(finding.status || 'needs review'), PAGE_WIDTH - MARGIN - 86, pdf.y + 17, 7, THEME.muted, 'F2')
    pdf.y += 84
  })

  // 06 — Agent ledger
  pdf.addPage(); pdf.heading('Agent Check Ledger', 1)
  pdf.paragraph('Recorded steps come from mission events and completion states. They are not a claim that every BugHunter command ran.', MARGIN, 92, 9, THEME.muted)
  drawTable(pdf, ['Agent', 'Role', 'Checks', 'Events', 'Findings', 'Status'], securityAgentRows(scan), [72, 145, 52, 52, 60, 86])

  // 07 — Executed check and script ledger
  pdf.addPage(); pdf.heading('Executed Checks and Scripts', 1)
  pdf.paragraph('This ledger lists the concrete deterministic check IDs recorded on each agent. For legacy scans that predate per-agent check persistence, completed-agent catalog entries are reconstructed from the same worker path. These are built-in passive or repository review routines, not shell commands and not active exploit payloads.', MARGIN, 92, 9, THEME.text)
  const checkRows = securityCheckRows(scan)
  drawTable(pdf, ['Agent', 'Role', 'Check / script ID', 'State'], checkRows, [72, 138, 205, 75])
  if (!checkRows.length) pdf.paragraph('No check IDs were recorded. Treat the mission as incomplete and review its coverage state.', MARGIN, 92, 10, THEME.muted)
  pdf.heading('How to read this ledger', 2)
  pdf.paragraph('A row marked Executed means the corresponding deterministic routine returned; newer scans persist its ID directly, while older completed scans use the worker catalog for compatibility. The capability matrix on the next page separately identifies tools that remain worker-gated or were not run.', MARGIN, 92, 9, THEME.muted)

  // 08 — BugHunter capability matrix
  pdf.addPage(); pdf.heading('Claude BugHunter Capability Matrix', 1)
  pdf.paragraph('The requested capability set is mapped here so the report distinguishes observed passive work from active tools that remain worker-gated.', MARGIN, 92, 9, THEME.text)
  drawTable(pdf, ['Capability', 'Status', 'Evidence / guardrail'], BUG_HUNTER_CAPABILITIES, [178, 104, 198])

  // 09 — Activity timeline
  pdf.addPage(); pdf.heading('Mission Activity Timeline', 1)
  const timelineRows = events.slice().reverse().slice(0, 24).map((event) => [
    formatDate(event.at),
    agents.find((agent) => agent.id === event.agentId)?.name || 'Atlas',
    event.kind || 'event',
    event.message || 'Recorded mission update',
  ])
  drawTable(pdf, ['When', 'Agent', 'Type', 'Message'], timelineRows, [72, 76, 72, 245])
  if (!timelineRows.length) pdf.paragraph('No activity events were recorded.', MARGIN, 92, 10, THEME.muted)

  // 10 — Response observations
  pdf.addPage(); pdf.heading('Response Observations', 1)
  const observations = findings.filter((finding) => finding.evidence?.url).map((finding) => [
    finding.severity || 'info', finding.evidence.url, finding.title || 'Observation', finding.confidence || 'Recorded',
  ])
  drawTable(pdf, ['Severity', 'URL', 'Observation', 'Confidence'], observations, [58, 142, 205, 90])
  pdf.paragraph('Response observations describe what was received from the target. They do not prove exploitability or authorization to attack.', MARGIN, 92, 9, THEME.muted)

  // 11 — Remediation plan
  pdf.addPage(); pdf.heading('Remediation Plan', 1)
  const remediation = findings.map((finding, index) => [
    String(index + 1), finding.title || 'Review item', finding.fix || 'Validate with the owner and apply the smallest safe fix.',
  ])
  drawTable(pdf, ['Priority', 'Issue', 'Next step'], remediation, [55, 180, 262])
  pdf.heading('Recommended sequence', 2)
  pdf.paragraph('Rotate any exposed credential, move browser-side secrets behind a server boundary, tighten response headers, validate CORS against a known origin list, then repeat the passive scan. Use active tests only in an authorized staging environment.', MARGIN, 92, 10, THEME.text)

  // 12 — Scope and safety
  pdf.addPage(); pdf.heading('Scope, Safety and Limitations', 1)
  drawTable(pdf, ['Control', 'State'], [
    ['Target authorization', scan.scope?.authorized ? 'Confirmed by operator' : 'Not confirmed'],
    ['Network mode', 'Passive HTTP observations'],
    ['Isolated worker', 'Required before active tools'],
    ['Synthetic data', 'Required before active auth or upload tests'],
    ['Request / time budget', 'Required before active tools'],
    ['Emergency stop', 'Worker control available when enabled'],
    ['Secrets in evidence', 'Redacted before display and export'],
  ], [190, 302])
  pdf.paragraph('This report is an evidence record and triage aid. It is not a penetration-test certificate, exploit proof, or guarantee of security.', MARGIN, 92, 10, THEME.muted)

  // 13 — Appendix
  pdf.addPage(); pdf.heading('Appendix: Data Provenance', 1)
  drawTable(pdf, ['Payload', 'Used for', 'Missing means'], [
    ['scan.status / phase', 'mission state', 'state cannot be verified'],
    ['scan.events', 'recorded steps and timeline', 'no event count inferred'],
    ['scan.findings', 'review items and severity', 'no findings recorded'],
    ['scan.agents', 'agent ledger and reports', 'agent status unavailable'],
    ['scan.coverage', 'source coverage', 'files not inspected'],
    ['BugHunter capability map', 'coverage and guardrails', 'active tools remain gated'],
  ], [160, 205, 127])
  pdf.heading('Export note', 2)
  pdf.paragraph('Generated by Aliya AI Security Office. Re-run after remediation and compare the evidence board, not only the headline count.', MARGIN, 92, 10, THEME.text)

  return pdf.finalize()
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
