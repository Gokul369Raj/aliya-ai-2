import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import cytoscape from 'cytoscape'
import fcose from 'cytoscape-fcose'
import { Cpu, Database, Download, Expand, Layers3, ListTree, Network, PanelsTopLeft, RotateCcw, Route, ScanSearch, Server, ShieldCheck, Shrink, Target, X, ZoomIn, ZoomOut } from 'lucide-react'
import { CATEGORY_COLORS, CATEGORY_LABELS, getNodeCategoryLabel } from '../graph-utils'

cytoscape.use(fcose)

const LAYER_ORDER = [
  'frontend',
  'ui',
  'routing',
  'middleware',
  'api',
  'controller',
  'backend',
  'auth',
  'service',
  'database',
  'cache',
  'response',
  'state',
  'errors',
  'infrastructure',
  'config',
  'utils',
  'unknown',
]

const FLOW_CATEGORY_HINTS = {
  full: ['frontend', 'ui', 'routing', 'middleware', 'api', 'controller', 'backend', 'auth', 'service', 'database', 'cache', 'response', 'state', 'errors', 'infrastructure', 'config', 'utils'],
  auth: ['frontend', 'ui', 'routing', 'middleware', 'api', 'controller', 'auth', 'service', 'database', 'cache', 'response', 'state', 'errors'],
  api: ['frontend', 'ui', 'routing', 'middleware', 'api', 'controller', 'backend', 'service', 'database', 'cache', 'response', 'errors', 'infrastructure'],
  db: ['api', 'controller', 'middleware', 'backend', 'service', 'database', 'cache', 'response', 'errors', 'infrastructure', 'state'],
  state: ['frontend', 'ui', 'state', 'api', 'controller', 'service', 'response', 'cache'],
  routing: ['frontend', 'ui', 'routing', 'middleware', 'api', 'controller', 'backend', 'response', 'errors'],
  component: ['frontend', 'ui', 'state', 'api', 'controller', 'utils'],
  startup: ['config', 'backend', 'routing', 'middleware', 'api', 'controller', 'service', 'database', 'cache'],
}

// Keep the primary path readable. The full graph remains available through the
// repository explorer; this canvas is an evidence-led architecture map, not a
// dependency dump.
const BASE_NODE_LIMIT = 24
const EXPANSION_BATCH = 8
const MAX_EXPANDED_NODES = 140
const MAX_RENDERED_EDGES = 96
const SEMANTIC_LABEL_LIMIT = 24
const COLUMN_WIDTH = 312
const COLUMN_GAP = 160
const NODE_WIDTH = 272
const NODE_HEIGHT = 164
const NODE_GAP = 30
const COLUMN_PADDING_TOP = 120
const COLUMN_PADDING_BOTTOM = 140
const WORLD_PADDING_X = 180
const WORLD_PADDING_Y = 100
const MIN_SCALE = 0.12
const MAX_SCALE = 4.5
const ZOOM_STEP = 1.18

const DIAGRAM_SCOPES = {
  all: {
    id: 'all',
    label: 'All layers',
    icon: Layers3,
    categories: null,
  },
  frontend: {
    id: 'frontend',
    label: 'Frontend',
    icon: PanelsTopLeft,
    categories: new Set(['frontend', 'ui', 'component', 'state', 'routing']),
    pathHints: ['client', 'frontend', 'web', 'components'],
  },
  backend: {
    id: 'backend',
    label: 'Backend',
    icon: Server,
    categories: new Set(['backend', 'api', 'controller', 'middleware', 'auth', 'service', 'database', 'cache', 'response', 'infrastructure', 'config', 'errors', 'repository', 'source', 'utilities', 'utils', 'unknown']),
    pathHints: ['server', 'backend', 'api', 'route', 'routes', 'controller', 'controllers', 'service', 'services', 'worker'],
  },
  api: {
    id: 'api',
    label: 'API / Routing',
    icon: Network,
    categories: new Set(['routing', 'api', 'controller', 'middleware']),
    pathHints: ['api', 'route', 'routes', 'router', 'controller', 'controllers', 'middleware'],
  },
  data: {
    id: 'data',
    label: 'Data / State',
    icon: Database,
    categories: new Set(['database', 'cache', 'state', 'response']),
    pathHints: ['model', 'models', 'database', 'db', 'schema', 'store', 'state', 'cache'],
  },
  security: {
    id: 'security',
    label: 'Security',
    icon: ShieldCheck,
    categories: new Set(['auth']),
    pathHints: ['auth', 'security', 'permission', 'permissions', 'guard', 'token', 'session'],
  },
  runtime: {
    id: 'runtime',
    label: 'Runtime / Infra',
    icon: Cpu,
    categories: new Set(['backend', 'service', 'infrastructure', 'config', 'errors', 'utils', 'unknown']),
    pathHints: ['server', 'worker', 'config', 'configs', 'infra', 'infrastructure', 'error', 'errors', 'util', 'utils'],
  },
}

const FRONTEND_CATEGORIES = DIAGRAM_SCOPES.frontend.categories

function matchesDiagramScope(node, stage, scopeId) {
  const scope = DIAGRAM_SCOPES[scopeId] || DIAGRAM_SCOPES.all
  if (!scope.categories) return true
  const normalizedPath = String(node?.path || '').replaceAll('\\', '/').toLowerCase()
  const layer = String(stage?.layer || getNodeCategoryLabel(node) || 'unknown').toLowerCase()
  const frontendPath = /(^|\/)(client|frontend|web|app|src\/components)(\/|$)/.test(normalizedPath)
  const backendPath = /(^|\/)(server|backend|api|routes?|controllers?|services?|models?|database|db|worker)(\/|$)/.test(normalizedPath)
  const pathHintMatch = (scope.pathHints || []).some((hint) => (
    normalizedPath.split('/').includes(hint)
    || normalizedPath.includes(`/${hint}.`)
  ))

  if (scope.id === 'frontend') {
    return FRONTEND_CATEGORIES.has(layer) || (frontendPath && !backendPath)
  }
  if (scope.id === 'backend') {
    return backendPath || (!frontendPath && !FRONTEND_CATEGORIES.has(layer))
  }
  return scope.categories.has(layer) || pathHintMatch
}

function getNodeId(nodeRef) {
  return typeof nodeRef === 'object' ? nodeRef?.id : nodeRef
}

function scoreNode(node) {
  return (node?.importance || 0) + ((node?.riskCount || 0) * 2) + (node?.type === 'important' ? 8 : 0)
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function formatEdgeType(type = '') {
  return type
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

function graphMotionDuration(defaultDuration = 260) {
  return typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ? 0
    : defaultDuration
}

function sortByPriority(nodes, flowStageMap, adjacency) {
  return [...nodes].sort((left, right) => {
    const leftStage = flowStageMap.get(left.id)?.sourceIndex ?? Number.MAX_SAFE_INTEGER
    const rightStage = flowStageMap.get(right.id)?.sourceIndex ?? Number.MAX_SAFE_INTEGER
    if (leftStage !== rightStage) return leftStage - rightStage
    const outboundDelta = (adjacency[right.id] || []).length - (adjacency[left.id] || []).length
    if (outboundDelta !== 0) return outboundDelta
    return scoreNode(right) - scoreNode(left)
  })
}

function buildExpandedFlow(activeFlow, analysis, expandedNodes, viewScope = 'all') {
  if (!activeFlow || !analysis?.graph?.nodes?.length) return null

  const nodes = analysis.graph.nodes
  const edges = analysis.graph.edges || []
  const adjacency = analysis.graph.adjacency || {}
  const nodesById = new Map(nodes.map((node) => [node.id, node]))
  const flowStageMap = new Map((activeFlow.stages || []).map((stage, index) => [stage.nodeId, { ...stage, sourceIndex: index }]))
  const relevantCategories = new Set([
    ...(activeFlow.layers || []),
    ...(FLOW_CATEGORY_HINTS[activeFlow.id] || []),
  ])

  const included = new Set(activeFlow.nodes)
  const queue = [...activeFlow.nodes]

  while (queue.length && included.size < BASE_NODE_LIMIT) {
    const currentId = queue.shift()
    const neighbors = (adjacency[currentId] || [])
      .map((neighborId) => nodesById.get(neighborId))
      .filter(Boolean)
      .filter((node) => node.type !== 'folder')
      .filter((node) => relevantCategories.has(getNodeCategoryLabel(node)) || flowStageMap.has(node.id))
      .sort((left, right) => scoreNode(right) - scoreNode(left))

    for (const neighbor of neighbors) {
      if (included.has(neighbor.id)) continue
      included.add(neighbor.id)
      queue.push(neighbor.id)
      if (included.size >= BASE_NODE_LIMIT) break
    }
  }

  for (const expandedId of expandedNodes) {
    if (included.size >= MAX_EXPANDED_NODES) break
    const neighbors = (adjacency[expandedId] || [])
      .map((neighborId) => nodesById.get(neighborId))
      .filter(Boolean)
      .filter((node) => node.type !== 'folder')
      .filter((node) => relevantCategories.has(getNodeCategoryLabel(node)) || flowStageMap.has(node.id))
      .sort((left, right) => scoreNode(right) - scoreNode(left))

    let added = 0
    for (const neighbor of neighbors) {
      if (included.has(neighbor.id)) continue
      included.add(neighbor.id)
      added += 1
      if (added >= EXPANSION_BATCH || included.size >= MAX_EXPANDED_NODES) break
    }
  }

  const visibleNodes = [...included]
    .map((nodeId) => nodesById.get(nodeId))
    .filter(Boolean)
    .filter((node) => matchesDiagramScope(node, flowStageMap.get(node.id), viewScope))

  const visibleIds = new Set(visibleNodes.map((node) => node.id))
  const visibleEdges = edges
    .filter((edge) => edge.type !== 'hierarchy')
    .filter((edge) => visibleIds.has(getNodeId(edge.source)) && visibleIds.has(getNodeId(edge.target)))
    .sort((left, right) => {
      const leftSource = getNodeId(left.source)
      const leftTarget = getNodeId(left.target)
      const rightSource = getNodeId(right.source)
      const rightTarget = getNodeId(right.target)
      const leftFlowScore = (flowStageMap.has(leftSource) ? 2 : 0) + (flowStageMap.has(leftTarget) ? 2 : 0)
      const rightFlowScore = (flowStageMap.has(rightSource) ? 2 : 0) + (flowStageMap.has(rightTarget) ? 2 : 0)
      if (leftFlowScore !== rightFlowScore) return rightFlowScore - leftFlowScore
      return (scoreNode(nodesById.get(rightSource)) + scoreNode(nodesById.get(rightTarget))) - (scoreNode(nodesById.get(leftSource)) + scoreNode(nodesById.get(leftTarget)))
    })
    .slice(0, MAX_RENDERED_EDGES)
    .map((edge) => ({
      ...edge,
      source: getNodeId(edge.source),
      target: getNodeId(edge.target),
    }))

  const orderedLayers = LAYER_ORDER.filter((layer) =>
    visibleNodes.some((node) => (flowStageMap.get(node.id)?.layer || getNodeCategoryLabel(node)) === layer)
  )

  const layeredNodes = orderedLayers.map((layer) => {
    const layerNodes = sortByPriority(
      visibleNodes
        .filter((node) => (flowStageMap.get(node.id)?.layer || getNodeCategoryLabel(node)) === layer)
        .map((node) => {
          const stage = flowStageMap.get(node.id)
          const hiddenNeighborCount = (adjacency[node.id] || []).filter((neighborId) => !visibleIds.has(neighborId)).length
          return {
            ...node,
            layer,
            stageIndex: stage?.sourceIndex ?? -1,
            stageSummary: stage?.summary || `${node.label} participates in the ${CATEGORY_LABELS[layer] || layer} layer.`,
            architectureRole: stage?.architectureRole || node.architectureRole || CATEGORY_LABELS[layer] || layer,
            dependencyCount: stage?.dependencyCount ?? (adjacency[node.id] || []).length,
            outboundCalls: stage?.outboundCalls ?? (adjacency[node.id] || []).length,
            riskCount: stage?.riskCount ?? node.riskCount ?? 0,
            hiddenNeighborCount,
          }
        }),
      flowStageMap,
      adjacency,
    )

    return { layer, nodes: layerNodes }
  }).filter((layerGroup) => layerGroup.nodes.length)

  return {
    ...activeFlow,
    visibleNodes,
    visibleEdges,
    layeredNodes,
    orderedLayers,
    expandedNodeCount: visibleNodes.length,
  }
}

// Cytoscape's default destroyRenderer() clears its host with raw
// `container.removeChild(...)`. React may be committing a layer change at the
// same time, so keep teardown outside that shared DOM mutation path. Hiding
// the container from Cytoscape makes destroy idempotent; Element.remove() is
// safe when a renderer child has already been detached.
function disposeCytoscape(instance, host) {
  if (!instance || instance.destroyed?.()) return

  const originalContainer = instance.container
  try {
    instance.container = () => null
    instance.destroy()
  } catch {
    // A renderer can already be half-destroyed during a concurrent unmount.
  } finally {
    instance.container = originalContainer
    while (host?.firstChild) host.firstChild.remove()
  }
}

function buildActiveChain(stageNodes = []) {
  const activeEdges = new Set()
  for (let index = 0; index < stageNodes.length - 1; index += 1) {
    activeEdges.add(`${stageNodes[index]}->${stageNodes[index + 1]}`)
  }
  return activeEdges
}

function buildLayout(expandedFlow, filteredLayers) {
  if (!expandedFlow || !filteredLayers.length) return null

  const layerIndex = new Map(filteredLayers.map((group, index) => [group.layer, index]))
  const nodesById = new Map(filteredLayers.flatMap((group) => group.nodes.map((node) => [node.id, node])))
  const stageLookup = new Map((expandedFlow.stages || []).map((stage, index) => [stage.nodeId, index]))
  const nodeLayouts = new Map()
  const columnMeta = []
  const stageStride = NODE_HEIGHT + NODE_GAP + 48

  filteredLayers.forEach((group, index) => {
    const x = WORLD_PADDING_X + index * (COLUMN_WIDTH + COLUMN_GAP)
    const primaryNodes = group.nodes.filter((node) => node.stageIndex >= 0)
    const contextualNodes = group.nodes.filter((node) => node.stageIndex < 0)

    const anchors = []
    let cursorY = COLUMN_PADDING_TOP

    for (const node of primaryNodes) {
      const preferredY = COLUMN_PADDING_TOP + stageLookup.get(node.id) * stageStride
      cursorY = Math.max(cursorY, preferredY)
      anchors.push({ node, y: cursorY })
      cursorY += NODE_HEIGHT + NODE_GAP
    }

    const contextualStartY = Math.max(cursorY + 24, COLUMN_PADDING_TOP + primaryNodes.length * 52)
    contextualNodes.forEach((node, contextualIndex) => {
      anchors.push({
        node,
        y: contextualStartY + contextualIndex * (NODE_HEIGHT + NODE_GAP),
      })
    })

    let columnHeight = 0
    anchors.forEach(({ node, y }) => {
      nodeLayouts.set(node.id, {
        id: node.id,
        x,
        y,
        width: NODE_WIDTH,
        height: NODE_HEIGHT,
        columnIndex: index,
        layer: group.layer,
      })
      columnHeight = Math.max(columnHeight, y + NODE_HEIGHT)
    })

    columnMeta.push({
      layer: group.layer,
      x,
      y: 28,
      width: COLUMN_WIDTH,
      height: Math.max(columnHeight + COLUMN_PADDING_BOTTOM, 360),
      index,
    })
  })

  const worldWidth = columnMeta.length
    ? columnMeta[columnMeta.length - 1].x + COLUMN_WIDTH + WORLD_PADDING_X
    : 0
  const worldHeight = columnMeta.length
    ? Math.max(...columnMeta.map((column) => column.height)) + WORLD_PADDING_Y
    : 0

  const outboundCounters = new Map()
  const inboundCounters = new Map()
  const channelOffsets = new Map()

  const edgeLayouts = expandedFlow.visibleEdges
    .filter((edge) => nodeLayouts.has(edge.source) && nodeLayouts.has(edge.target))
    .map((edge, index) => {
      const sourceBox = nodeLayouts.get(edge.source)
      const targetBox = nodeLayouts.get(edge.target)
      const sourceNode = nodesById.get(edge.source)
      const targetNode = nodesById.get(edge.target)
      const sourceStage = stageLookup.get(edge.source)
      const targetStage = stageLookup.get(edge.target)
      const sourceLayerIndex = layerIndex.get(sourceBox.layer) ?? sourceBox.columnIndex
      const targetLayerIndex = layerIndex.get(targetBox.layer) ?? targetBox.columnIndex
      const direction = targetLayerIndex >= sourceLayerIndex ? 'forward' : 'return'
      const edgeKey = `${edge.source}->${edge.target}`
      const bundleKey = `${Math.min(sourceLayerIndex, targetLayerIndex)}:${Math.max(sourceLayerIndex, targetLayerIndex)}:${direction}`

      const outboundKey = `${edge.source}:${direction}`
      const inboundKey = `${edge.target}:${direction}`
      const outIndex = outboundCounters.get(outboundKey) || 0
      const inIndex = inboundCounters.get(inboundKey) || 0
      outboundCounters.set(outboundKey, outIndex + 1)
      inboundCounters.set(inboundKey, inIndex + 1)

      const channelIndex = channelOffsets.get(bundleKey) || 0
      channelOffsets.set(bundleKey, channelIndex + 1)

      const sourceY = sourceBox.y + 28 + outIndex * 16
      const targetY = targetBox.y + 28 + inIndex * 16
      const sourceAnchorX = direction === 'forward' ? sourceBox.x + sourceBox.width : sourceBox.x
      const targetAnchorX = direction === 'forward' ? targetBox.x : targetBox.x + targetBox.width
      const stem = 26 + Math.abs(outIndex - inIndex) * 4
      const laneSide = direction === 'forward' ? 1 : -1
      const laneBaseX = direction === 'forward'
        ? sourceBox.x + sourceBox.width + 36 + (channelIndex % 3) * 22
        : sourceBox.x - 36 - (channelIndex % 3) * 22
      const laneX = direction === 'forward'
        ? Math.min(laneBaseX, targetAnchorX - 56)
        : Math.max(laneBaseX, targetAnchorX + 56)
      const midpointX = (sourceAnchorX + targetAnchorX) / 2
      const sameColumn = sourceLayerIndex === targetLayerIndex
      const baseColor = CATEGORY_COLORS[targetNode?.layer || targetBox.layer] || CATEGORY_COLORS.unknown

      let d
      if (sameColumn) {
        const loopX = sourceBox.x + sourceBox.width + 74 + (channelIndex % 4) * 20
        const controlY = sourceY < targetY ? targetY - 42 : targetY + 42
        d = [
          `M ${sourceBox.x + sourceBox.width} ${sourceY}`,
          `C ${loopX} ${sourceY}, ${loopX} ${controlY}, ${midpointX} ${controlY}`,
          `S ${targetBox.x + sourceBox.width} ${targetY}, ${targetBox.x + sourceBox.width} ${targetY}`,
          `L ${targetBox.x + sourceBox.width - 18} ${targetY}`,
        ].join(' ')
      } else {
        d = [
          `M ${sourceAnchorX} ${sourceY}`,
          `L ${sourceAnchorX + stem * laneSide} ${sourceY}`,
          `C ${laneX} ${sourceY}, ${laneX} ${sourceY}, ${laneX} ${(sourceY + targetY) / 2}`,
          `S ${laneX} ${targetY}, ${targetAnchorX - stem * laneSide} ${targetY}`,
          `L ${targetAnchorX} ${targetY}`,
        ].join(' ')
      }

      return {
        id: `${edge.source}-${edge.target}-${index}`,
        edge,
        edgeKey,
        sourceNode,
        targetNode,
        sourceStage,
        targetStage,
        direction,
        bundleKey,
        d,
        color: baseColor,
        laneX,
      }
    })

  return {
    nodeLayouts,
    edgeLayouts,
    columnMeta,
    worldWidth,
    worldHeight,
  }
}

export function LayeredFlowView({
  analysis,
  activeFlow,
  onHover,
  onSelect,
}) {
  const rootRef = useRef(null)
  const containerRef = useRef(null)
  const cyRef = useRef(null)
  const onHoverRef = useRef(onHover)
  const onSelectRef = useRef(onSelect)
  const [selectedLocalNodeId, setSelectedLocalNodeId] = useState('')
  const [isGraphFullscreen, setIsGraphFullscreen] = useState(false)
  const [viewScope, setViewScope] = useState('all')
  const [showNodeIndex, setShowNodeIndex] = useState(false)
  const [nodeQuery, setNodeQuery] = useState('')
  const [traceMode, setTraceMode] = useState(false)
  const [semanticLens, setSemanticLens] = useState(false)

  const unscopedFlow = useMemo(
    () => buildExpandedFlow(activeFlow, analysis, new Set(), 'all'),
    [activeFlow?.id, activeFlow?.nodes, activeFlow?.stages, activeFlow?.layers, activeFlow?.edgeKeys, analysis],
  )

  const expandedFlow = useMemo(
    () => viewScope === 'all'
      ? unscopedFlow
      : buildExpandedFlow(activeFlow, analysis, new Set(), viewScope),
    [activeFlow?.id, activeFlow?.nodes, activeFlow?.stages, activeFlow?.layers, activeFlow?.edgeKeys, analysis, unscopedFlow, viewScope],
  )

  const scopeCounts = useMemo(() => {
    const stageLookup = new Map((activeFlow?.stages || []).map((stage) => [stage.nodeId, stage]))
    return Object.keys(DIAGRAM_SCOPES).reduce((counts, scopeId) => {
      counts[scopeId] = (unscopedFlow?.visibleNodes || []).filter((node) => (
        matchesDiagramScope(node, stageLookup.get(node.id), scopeId)
      )).length
      return counts
    }, {})
  }, [activeFlow?.stages, unscopedFlow])

  const currentFlowNodeId = activeFlow?.nodes?.[activeFlow?.currentIndex] || ''
  const focusNodeId = activeFlow?.isPlaybackActive ? currentFlowNodeId : ''
  const nodeIndex = useMemo(() => (
    (expandedFlow?.visibleNodes || [])
      .map((node) => ({
        ...node,
        stageIndex: (activeFlow?.stages || []).findIndex((stage) => stage.nodeId === node.id),
      }))
      .sort((left, right) => {
        const leftStage = left.stageIndex < 0 ? Number.MAX_SAFE_INTEGER : left.stageIndex
        const rightStage = right.stageIndex < 0 ? Number.MAX_SAFE_INTEGER : right.stageIndex
        return leftStage - rightStage || String(left.label || '').localeCompare(String(right.label || ''))
      })
  ), [activeFlow?.stages, expandedFlow?.visibleNodes])

  const filteredNodeIndex = useMemo(() => {
    const query = nodeQuery.trim().toLowerCase()
    if (!query) return nodeIndex
    return nodeIndex.filter((node) => `${node.label || ''} ${node.path || ''}`.toLowerCase().includes(query))
  }, [nodeIndex, nodeQuery])

  // Parent selection state can legitimately change the callback identity. Keep
  // Cytoscape's event handlers pointed at the latest callbacks without making
  // the graph instance tear down and remount on every node click.
  useEffect(() => {
    onHoverRef.current = onHover
    onSelectRef.current = onSelect
  }, [onHover, onSelect])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    // Cytoscape owns the children it mounts into the host. Dispose the prior
    // instance before mounting the next one, but never ask React to reconcile
    // Cytoscape-owned children. Mutating that child list during a concurrent
    // React commit is what caused the intermittent `removeChild` exception.
    const previous = cyRef.current
    cyRef.current = null
    if (previous) {
      disposeCytoscape(previous, container)
    }

    if (!expandedFlow?.visibleNodes?.length) return

    const stageIndexByNode = new Map((activeFlow?.stages || []).map((stage, index) => [stage.nodeId, index]))
    const nodes = expandedFlow.visibleNodes.map((node) => {
      const layer = stageIndexByNode.has(node.id)
        ? activeFlow.stages[stageIndexByNode.get(node.id)]?.layer
        : getNodeCategoryLabel(node)
      const isPrimary = stageIndexByNode.has(node.id)
      const size = Math.max(18, Math.min(44, (node.renderedSize || node.size || 14) * (isPrimary ? 1.35 : 1)))

      return {
        data: {
          id: node.id,
          // Keep the canvas label short like Archify's boxes; the full source
          // path remains available in the evidence/inspector panel on select.
          label: node.label,
          path: node.path || node.label,
          layer,
          size,
          color: CATEGORY_COLORS[layer] || node.color || CATEGORY_COLORS.unknown,
          stage: stageIndexByNode.get(node.id),
        },
        classes: `${isPrimary ? 'primary-flow' : 'context-node'} ${node.type || ''}`,
      }
    })

    const edges = expandedFlow.visibleEdges.map((edge, index) => ({
      data: {
        id: `${edge.source}-${edge.target}-${index}`,
        source: edge.source,
        target: edge.target,
        flowEdge: activeFlow?.edgeKeys?.includes(`${edge.source}->${edge.target}`),
        edgeType: edge.type || 'relationship',
        semanticLabelEligible: index < SEMANTIC_LABEL_LIMIT,
        edgeLabel: semanticLens
          && index < SEMANTIC_LABEL_LIMIT
          && activeFlow?.edgeKeys?.includes(`${edge.source}->${edge.target}`)
          ? formatEdgeType(edge.type || 'relationship')
          : '',
      },
      classes: activeFlow?.edgeKeys?.includes(`${edge.source}->${edge.target}`) ? 'flow-edge' : 'context-edge',
    }))

    const cy = cytoscape({
      container: containerRef.current,
      // Keep the CSS pixel coordinate system stable in the split workbench.
      // High-DPI backing-store scaling otherwise doubles the graph's pan and
      // leaves the boxes below the visible canvas in some embedded browsers.
      pixelRatio: 1,
      minZoom: 0.18,
      maxZoom: 3.5,
      wheelSensitivity: 0.22,
      elements: [...nodes, ...edges],
      style: [
        {
          selector: 'node',
          style: {
            label: 'data(label)',
            width: 154,
            height: 58,
            shape: 'rectangle',
            color: '#111111',
            'font-size': 10,
            'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace',
            'text-wrap': 'wrap',
            'text-max-width': 142,
            'text-valign': 'center',
            'text-halign': 'center',
            'background-color': '#fffdf8',
            'border-width': 2,
            'border-color': 'data(color)',
          },
        },
        {
          selector: 'node.primary-flow',
          style: {
            'border-width': 3,
            'border-color': '#111111',
            'background-color': '#b9f7c5',
            color: '#111111',
          },
        },
        {
          selector: 'node.current',
          style: {
            'border-width': 4,
            'border-color': '#111111',
            'background-color': '#ffd23f',
            color: '#111111',
            'font-size': 11,
          },
        },
        {
          selector: 'node.selected',
          style: {
            'border-width': 4,
            'border-color': '#111111',
            'background-color': '#ff5c8a',
            color: '#111111',
          },
        },
        {
          selector: 'node.hovered',
          style: {
            'border-width': 3,
            'border-color': '#111111',
            'background-color': '#ffd23f',
          },
        },
        {
          selector: 'node.dimmed',
          style: { opacity: 0.12 },
        },
        {
          selector: 'edge',
          style: {
            label: 'data(edgeLabel)',
            width: 1.5,
            'line-color': '#111111',
            'target-arrow-color': '#111111',
            'target-arrow-shape': 'triangle',
            'curve-style': 'bezier',
            opacity: 0.45,
            color: '#111111',
            'font-size': 7,
            'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace',
            'text-background-color': '#fffdf8',
            'text-background-opacity': 0.98,
            'text-background-padding': 2,
            'text-border-width': 1,
            'text-border-color': '#111111',
            'text-rotation': 'autorotate',
          },
        },
        {
          selector: 'edge.flow-edge',
          style: {
            width: 2.4,
            'line-color': '#0cb531',
            'target-arrow-color': '#0cb531',
            opacity: 0.8,
            color: '#111111',
            'font-size': 8,
          },
        },
        {
          selector: 'edge.linked',
          style: {
            width: 3,
            'line-color': '#ff5c8a',
            'target-arrow-color': '#ff5c8a',
            opacity: 0.95,
          },
        },
        {
          selector: 'edge.dimmed',
          style: { opacity: 0.08 },
        },
        {
          selector: '.trace-dimmed',
          style: { opacity: 0.12 },
        },
      ],
    })

    cy.on('tap', 'node', (event) => {
      const nodeId = event.target.id()
      setSelectedLocalNodeId((current) => (current === nodeId ? '' : nodeId))
      onSelectRef.current?.(nodeId)
    })

    cy.on('mouseover', 'node', (event) => {
      onHoverRef.current?.(event.target.id())
    })

    cy.on('mouseout', 'node', () => {
      onHoverRef.current?.('')
    })

    cy.layout({
      name: 'fcose',
      animate: false,
      fit: true,
      padding: 52,
      nodeRepulsion: 5200,
      idealEdgeLength: (edge) => (edge.data('flowEdge') ? 115 : 150),
      gravity: 0.18,
      numIter: 1000,
      randomize: true,
    }).run()

    cyRef.current = cy

    // The workbench can finish measuring one frame after Cytoscape mounts
    // (especially when the explorer opens from a tab). Re-measure and fit on
    // the next paint so the evidence boxes never land outside the visible
    // canvas or appear as a blank paper surface.
    requestAnimationFrame(() => {
      if (cyRef.current !== cy || cy.destroyed?.()) return
      cy.resize()
      cy.fit(null, 52)
    })

    return () => {
      if (cyRef.current === cy) cyRef.current = null
      disposeCytoscape(cy, containerRef.current || container)
    }
  }, [activeFlow?.edgeKeys, activeFlow?.id, activeFlow?.stages, expandedFlow])

  useEffect(() => {
    const cy = cyRef.current
    if (!cy) return

    cy.elements().removeClass('current selected hovered dimmed linked trace-dimmed')

    cy.edges().forEach((edge) => {
      edge.data('edgeLabel', semanticLens
        && edge.data('semanticLabelEligible')
        && edge.data('flowEdge')
        ? formatEdgeType(edge.data('edgeType') || 'relationship')
        : '')
    })

    if (traceMode) {
      const route = cy.nodes('.primary-flow').union(cy.edges('.flow-edge'))
      cy.elements().difference(route).addClass('trace-dimmed')
    }

    if (currentFlowNodeId) {
      cy.getElementById(currentFlowNodeId).addClass('current')
    }

    const primaryFocus = focusNodeId || selectedLocalNodeId

    if (primaryFocus) {
      const node = cy.getElementById(primaryFocus)
      if (node.length) {
        const neighborhood = focusNodeId ? node.closedNeighborhood() : node
        node.addClass('selected')
        neighborhood.addClass('linked')
        cy.elements().difference(neighborhood).addClass('dimmed')
        cy.animate({ fit: { eles: focusNodeId ? neighborhood : node.closedNeighborhood(), padding: 96 }, duration: graphMotionDuration() })
      }
    }
  }, [currentFlowNodeId, focusNodeId, selectedLocalNodeId, semanticLens, traceMode])

  const resetView = useCallback(() => {
    cyRef.current?.fit(null, 52)
  }, [])

  const zoomBy = useCallback((factor) => {
    const cy = cyRef.current
    if (!cy) return
    cy.zoom({
      level: cy.zoom() * factor,
      renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
    })
  }, [])

  const focusCurrent = useCallback(() => {
    const cy = cyRef.current
    if (!cy || !currentFlowNodeId) return
    const node = cy.getElementById(currentFlowNodeId)
    if (node.length) cy.animate({ fit: { eles: node.closedNeighborhood(), padding: 90 }, duration: graphMotionDuration() })
  }, [currentFlowNodeId])

  const focusNode = useCallback((nodeId) => {
    const cy = cyRef.current
    if (!cy || !nodeId) return
    setSelectedLocalNodeId(nodeId)
    onSelectRef.current?.(nodeId)
    const node = cy.getElementById(nodeId)
    if (node.length) cy.animate({ fit: { eles: node.closedNeighborhood(), padding: 90 }, duration: graphMotionDuration() })
  }, [])

  const exportDiagram = useCallback(() => {
    const cy = cyRef.current
    if (!cy) return
    const png = cy.png({ full: true, scale: 2, bg: '#f3eee7' })
    const anchor = document.createElement('a')
    anchor.href = png
    anchor.download = `${activeFlow?.id || 'architecture-flow'}.png`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
  }, [activeFlow?.id])

  useEffect(() => {
    const handleFullscreenChange = () => {
      const fullscreen = document.fullscreenElement === rootRef.current
      setIsGraphFullscreen(fullscreen)
      window.requestAnimationFrame(() => {
        cyRef.current?.resize()
        cyRef.current?.fit(null, 52)
      })
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  }, [])

  const toggleGraphFullscreen = useCallback(async () => {
    if (document.fullscreenElement === rootRef.current) {
      await document.exitFullscreen()
      return
    }

    await rootRef.current?.requestFullscreen()
  }, [])

  const visibleEdgeCount = expandedFlow?.visibleEdges?.length || 0
  const verifiedEdgeCount = expandedFlow?.visibleEdges?.filter((edge) => (
    activeFlow?.edgeKeys?.includes(`${edge.source}->${edge.target}`)
  )).length || 0

  return (
    <div ref={rootRef} className="architecture-simple-graph">
      <div className="architecture-simple-toolbar">
        <div>
          <strong>{expandedFlow?.label || 'Architecture Graph'}</strong>
          <span>{expandedFlow?.expandedNodeCount || 0} boxes · {DIAGRAM_SCOPES[viewScope]?.label || 'All layers'} view · source-backed</span>
        </div>
        <div className="architecture-toolbar-status" aria-live="polite">
          <span className="architecture-status-pill is-source">SOURCE-BACKED</span>
          <span className="architecture-status-pill">{activeFlow?.confidence ?? '—'}% confidence</span>
          <span className="architecture-status-pill">{verifiedEdgeCount}/{visibleEdgeCount} verified edges</span>
        </div>
      </div>
      <div className="architecture-flow-scope-row">
        <span className="architecture-flow-scope-label">VIEW</span>
        <div className="architecture-scope-switcher" role="group" aria-label="Architecture layer view">
          {Object.entries(DIAGRAM_SCOPES).map(([scopeId, scope]) => {
            const Icon = scope.icon
            const nodeCount = scopeCounts[scopeId] || 0
            const isUnavailable = scopeId !== 'all' && nodeCount === 0
            return (
              <button
                key={scopeId}
                type="button"
                className={`architecture-scope-btn ${viewScope === scopeId ? 'active' : ''}`}
                aria-pressed={viewScope === scopeId}
                disabled={isUnavailable}
                title={isUnavailable ? `No source-backed ${scope.label.toLowerCase()} boxes in this flow` : `Show ${nodeCount} source-backed ${scope.label.toLowerCase()} boxes`}
                onClick={() => { setViewScope(scopeId); setSelectedLocalNodeId('') }}
              >
                <Icon size={12} aria-hidden="true" />
                <span>{scope.label}</span>
                <small className="architecture-scope-count">{nodeCount}</small>
              </button>
            )
          })}
        </div>
      </div>
      <div className="architecture-simple-actions" aria-label="Architecture graph controls">
        <button
          className={`graph-control-btn ${traceMode ? 'active' : ''}`}
          onClick={() => setTraceMode((value) => !value)}
          title="Trace the verified route"
          aria-label="Trace route"
          aria-pressed={traceMode}
          disabled={!expandedFlow?.visibleNodes?.length}
        >
          <Route size={15} />
          <span>Route</span>
        </button>
        <button
          className={`graph-control-btn ${semanticLens ? 'active' : ''}`}
          onClick={() => setSemanticLens((value) => !value)}
          title="Show semantic edge labels and relationship types"
          aria-label="Semantic lens"
          aria-pressed={semanticLens}
          disabled={!expandedFlow?.visibleEdges?.length}
        >
          <ScanSearch size={15} />
          <span>Lens</span>
        </button>
        <button
          className={`graph-control-btn ${showNodeIndex ? 'active' : ''}`}
          onClick={() => setShowNodeIndex((value) => !value)}
          title="Open node index"
          aria-label="Node index"
          aria-pressed={showNodeIndex}
          disabled={!expandedFlow?.visibleNodes?.length}
        >
          <ListTree size={15} />
          <span>Nodes</span>
        </button>
        <button
          className="graph-control-btn"
          onClick={exportDiagram}
          title="Export diagram as PNG"
          aria-label="Export diagram"
          disabled={!expandedFlow?.visibleNodes?.length}
        >
          <Download size={15} />
          <span>Export</span>
        </button>
        {currentFlowNodeId && (
          <button className="graph-control-btn" onClick={focusCurrent} title="Focus Current Step">
            <Target size={15} />
            <span>Focus</span>
          </button>
        )}
        <button className="graph-control-btn" onClick={() => zoomBy(1.25)} title="Zoom In" aria-label="Zoom in" disabled={!expandedFlow?.visibleNodes?.length}>
          <ZoomIn size={15} />
          <span>Zoom In</span>
        </button>
        <button className="graph-control-btn" onClick={() => zoomBy(0.75)} title="Zoom Out" aria-label="Zoom out" disabled={!expandedFlow?.visibleNodes?.length}>
          <ZoomOut size={15} />
          <span>Zoom Out</span>
        </button>
        <button className="graph-control-btn" onClick={resetView} title="Reset View" aria-label="Reset view" disabled={!expandedFlow?.visibleNodes?.length}>
          <RotateCcw size={15} />
          <span>Reset</span>
        </button>
        <button
          className="graph-control-btn"
          onClick={toggleGraphFullscreen}
          title={isGraphFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          aria-label={isGraphFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
        >
          {isGraphFullscreen ? <Shrink size={15} /> : <Expand size={15} />}
          <span>{isGraphFullscreen ? 'Exit' : 'Fullscreen'}</span>
        </button>
      </div>
      {/* Keep the Cytoscape host mounted while a layer changes.  Replacing this
          host with the empty-state node makes React reconcile a DOM subtree
          that Cytoscape owns, which is the source of the intermittent
          `removeChild` crash when switching Backend ⇄ Frontend. */}
      <div
        ref={containerRef}
        className="architecture-simple-canvas"
        aria-hidden={!expandedFlow?.visibleNodes?.length}
        style={!expandedFlow?.visibleNodes?.length ? { display: 'none' } : undefined}
      />
      {!expandedFlow?.visibleNodes?.length && (
        <div className="empty-state">
          <strong>{activeFlow ? `No ${DIAGRAM_SCOPES[viewScope]?.label || 'selected'} boxes in this flow` : 'Select a flow to view architecture graph'}</strong>
          <p>{activeFlow ? 'This is an evidence result, not an invented placeholder. Try All layers or choose an API/Application flow.' : 'Choose a verified flow from the explorer.'}</p>
        </div>
      )}
      {showNodeIndex && expandedFlow?.visibleNodes?.length > 0 && (
        <aside className="architecture-node-index" aria-label="Node index">
          <div className="architecture-node-index-head">
            <div>
              <strong>Node index</strong>
              <span>{filteredNodeIndex.length} of {nodeIndex.length} source-backed boxes</span>
            </div>
            <button type="button" className="architecture-node-index-close" onClick={() => setShowNodeIndex(false)} aria-label="Close node index" title="Close node index">
              <X size={14} />
            </button>
          </div>
          <label className="architecture-node-index-search">
            <ScanSearch size={13} />
            <input value={nodeQuery} onChange={(event) => setNodeQuery(event.target.value)} placeholder="Find a node" aria-label="Find a node" />
          </label>
          <div className="architecture-node-index-list">
            {filteredNodeIndex.map((node) => (
              <button type="button" key={node.id} className={selectedLocalNodeId === node.id ? 'active' : ''} onClick={() => focusNode(node.id)}>
                <span>{node.label || node.path}</span>
                <small>{node.path || 'source-backed node'}</small>
              </button>
            ))}
            {!filteredNodeIndex.length && <p>No matching source-backed nodes.</p>}
          </div>
        </aside>
      )}
    </div>
  )
}
