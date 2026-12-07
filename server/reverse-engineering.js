const path = require('path');
const parser = require('@babel/parser');

const JAVASCRIPT_EXTENSIONS = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts']);

function normalizePath(filePath) {
  return String(filePath || '').split(path.sep).join('/');
}

function fileId(filePath) {
  return `file:${normalizePath(filePath)}`;
}

function parserPlugins(filePath) {
  const ext = path.posix.extname(normalizePath(filePath)).toLowerCase();
  const plugins = [];
  if (['.ts', '.tsx', '.mts', '.cts'].includes(ext)) plugins.push('typescript');
  if (['.jsx', '.tsx'].includes(ext)) plugins.push('jsx');
  return plugins;
}

function parseFile(file) {
  const filePath = normalizePath(file.path);
  if (!JAVASCRIPT_EXTENSIONS.has(path.posix.extname(filePath).toLowerCase())) return null;
  try {
    return parser.parse(file.content || '', {
      sourceType: 'unambiguous',
      plugins: parserPlugins(filePath),
      attachComment: false,
      errorRecovery: true,
    });
  } catch {
    return null;
  }
}

function location(node) {
  return node?.loc?.start?.line ? {
    line: node.loc.start.line,
    endLine: node.loc.end?.line || node.loc.start.line,
  } : null;
}

function identifierName(node) {
  if (!node) return '';
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'PrivateName') return identifierName(node.id);
  if (node.type === 'StringLiteral') return node.value;
  if (node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') {
    const object = identifierName(node.object);
    const property = node.computed ? identifierName(node.property) : node.property?.name || '';
    return object && property ? `${object}.${property}` : object || property;
  }
  return '';
}

function declarationNames(node) {
  if (!node) return [];
  if (node.type === 'FunctionDeclaration' || node.type === 'ClassDeclaration') {
    return node.id?.name ? [node.id.name] : [];
  }
  if (node.type === 'VariableDeclaration') {
    return node.declarations.flatMap((declaration) => declarationNames(declaration));
  }
  if (node.type === 'VariableDeclarator') {
    if (node.id?.type === 'Identifier') return [node.id.name];
    if (node.id?.type === 'ObjectPattern') return node.id.properties.map((property) => identifierName(property.value || property.key)).filter(Boolean);
  }
  return [];
}

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (['loc', 'start', 'end', 'extra', 'leadingComments', 'innerComments', 'trailingComments'].includes(key)) continue;
    if (Array.isArray(value)) value.forEach((child) => walk(child, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}

function extractFileEvidence(file, ast) {
  const filePath = normalizePath(file.path);
  const imports = [];
  const symbols = [];
  const exports = [];
  const calls = [];
  const routes = [];

  walk(ast, (node) => {
    if (node.type === 'ImportDeclaration') {
      imports.push({
        specifier: node.source?.value || '',
        type: 'import',
        bindings: node.specifiers.map((specifier) => ({
          local: specifier.local?.name || '',
          imported: specifier.imported?.name || (specifier.type === 'ImportDefaultSpecifier' ? 'default' : '*'),
        })).filter((binding) => binding.local),
        location: location(node),
      });
    }
    if (node.type === 'ExportNamedDeclaration' || node.type === 'ExportDefaultDeclaration') {
      const names = declarationNames(node.declaration);
      exports.push(...names.map((name) => ({ name, location: location(node.declaration || node) })));
      if (node.source?.value) imports.push({ specifier: node.source.value, type: 're-export', bindings: [], location: location(node) });
    }
    if (node.type === 'CallExpression') {
      const callee = identifierName(node.callee);
      const root = callee.split('.')[0];
      const call = { name: callee || node.callee?.type || 'call', root, location: location(node) };
      calls.push(call);
      if (/^(app|router|server)\.(get|post|put|patch|delete|options|head|use)$/.test(callee)) {
        const firstArg = node.arguments?.[0];
        routes.push({ method: callee.split('.').pop(), path: firstArg?.value || '', location: location(node) });
      }
      if (node.callee?.type === 'Import' && node.arguments?.[0]?.value) {
        imports.push({ specifier: node.arguments[0].value, type: 'dynamic', bindings: [], location: location(node) });
      }
      if (node.callee?.type === 'Identifier' && node.callee.name === 'require' && node.arguments?.[0]?.value) {
        imports.push({ specifier: node.arguments[0].value, type: 'require', bindings: [], location: location(node) });
      }
    }
    if (['FunctionDeclaration', 'ClassDeclaration', 'VariableDeclaration'].includes(node.type)) {
      for (const name of declarationNames(node)) symbols.push({ name, kind: node.type, location: location(node) });
    }
  });

  return {
    path: filePath,
    id: fileId(filePath),
    imports,
    symbols: [...new Map(symbols.map((symbol) => [`${symbol.name}:${symbol.location?.line}`, symbol])).values()].slice(0, 160),
    exports: [...new Map(exports.map((item) => [`${item.name}:${item.location?.line}`, item])).values()].slice(0, 80),
    calls: calls.slice(0, 500),
    routes: routes.slice(0, 80),
  };
}

function buildReverseEngineeringEvidence(files, resolveModuleTarget) {
  const records = files.map((file) => {
    const ast = parseFile(file);
    return ast ? extractFileEvidence(file, ast) : null;
  }).filter(Boolean);
  const byPath = new Map(records.map((record) => [record.path, record]));
  const edges = [];
  const edgeKeys = new Set();
  const addEdge = (source, target, type, evidence) => {
    if (!source || !target || source === target) return;
    const key = `${source}|${target}|${type}|${evidence?.line || ''}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ source, target, type, evidence });
  };

  for (const record of records) {
    for (const imported of record.imports) {
      const cleanSpecifier = String(imported.specifier || '').split(/[?#]/)[0];
      const target = resolveModuleTarget(record.path, cleanSpecifier, new Set(byPath.keys()));
      if (!target) continue;
      const targetRecord = byPath.get(normalizePath(target));
      const evidence = {
        path: record.path,
        line: imported.location?.line || null,
        endLine: imported.location?.endLine || imported.location?.line || null,
        detail: `${imported.type} ${cleanSpecifier}`,
      };
      addEdge(record.id, fileId(target), imported.type === 'dynamic' ? 'dynamic-import' : imported.type === 're-export' ? 're-export' : 'dependency', evidence);

      const importedLocals = new Set((imported.bindings || []).map((binding) => binding.local).filter(Boolean));
      const calledImport = record.calls.find((call) => importedLocals.has(call.root));
      if (calledImport) {
        const targetSymbols = new Set([
          ...(targetRecord?.symbols || []).map((symbol) => symbol.name),
          ...(targetRecord?.exports || []).map((symbol) => symbol.name),
        ]);
        addEdge(record.id, fileId(target), 'function-call', {
          path: record.path,
          line: calledImport.location?.line || evidence.line,
          endLine: calledImport.location?.endLine || evidence.endLine,
          symbol: targetSymbols.has(calledImport.root) ? calledImport.root : calledImport.root,
          detail: `called ${calledImport.name}`,
        });
      }
    }
  }

  return {
    engine: 'babel-ast-static',
    records,
    edges,
    coverage: {
      parsedFiles: records.length,
      sourceFiles: files.filter((file) => JAVASCRIPT_EXTENSIONS.has(path.posix.extname(normalizePath(file.path)).toLowerCase())).length,
      symbols: records.reduce((count, record) => count + record.symbols.length, 0),
      imports: records.reduce((count, record) => count + record.imports.length, 0),
      calls: records.reduce((count, record) => count + record.calls.length, 0),
      routes: records.reduce((count, record) => count + record.routes.length, 0),
    },
    unknowns: [
      'AST evidence is static and does not establish runtime execution or dynamic module targets.',
      'Reflection, generated code, native extensions, and environment-controlled branches require runtime evidence.',
    ],
  };
}

module.exports = { buildReverseEngineeringEvidence };
