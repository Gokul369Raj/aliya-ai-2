const test = require('node:test');
const assert = require('node:assert/strict');

const { buildArchitectureIntelligence } = require('./server/architecture-intelligence');

test('reverse-engineering ledger reports observed methods and explicit unknowns', () => {
  const files = [
    {
      path: 'src/index.js',
      content: "import { createApp } from './app.js';\ncreateApp();\n",
    },
    {
      path: 'src/app.js',
      content: "export function createApp() {\n  return fetch('/api/orders');\n}\n",
    },
    {
      path: 'src/orders.js',
      content: "export function listOrders() { return []; }\n",
    },
  ];

  const architecture = buildArchitectureIntelligence(files, 'fixture');
  const ledger = architecture.reverseEngineering;

  assert.equal(ledger.mode, 'static-source-analysis');
  assert.equal(ledger.coverage.sourceFiles, 3);
  assert.ok(ledger.coverage.resolvedImportCount >= 1);
  assert.ok(ledger.coverage.semanticEdgeCount >= 1);
  assert.ok(ledger.methods.some((method) => method.id === 'module-resolution' && method.status === 'observed'));
  assert.ok(ledger.methods.some((method) => method.id === 'symbol-graph' && method.status === 'observed'));
  assert.ok(ledger.unknowns.some((unknown) => /runtime execution/i.test(unknown)));
  assert.ok(Object.keys(ledger.edgeTypeCounts).length > 0);
  const callEdge = architecture.semanticEdges.find((edge) => edge.type === 'function-call');
  assert.ok(callEdge?.evidence?.path);
  assert.ok(Number.isInteger(callEdge?.evidence?.line));
});
