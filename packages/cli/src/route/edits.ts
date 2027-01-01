import ts from 'typescript';

/**
 * Additions to files that people also edit. Each takes a file's text and
 * returns the new text: unchanged if the entry is already there, or null if the
 * place for it cannot be found. Prettier tidies the layout afterwards.
 */

const parse = (source: string) =>
  ts.createSourceFile('file.ts', source, ts.ScriptTarget.Latest, /* setParentNodes */ true);

const insertAt = (source: string, position: number, text: string) =>
  source.slice(0, position) + text + source.slice(position);

/** The position after `position` and any comments on the rest of its line. */
const afterComments = (source: string, position: number) =>
  ts.getTrailingCommentRanges(source, position)?.at(-1)?.end ?? position;

/** Add to the end of a comma-separated list, whether or not it ends in a comma. */
function appendToList(source: string, list: ts.NodeArray<ts.Node>, text: string): string {
  const last = list.at(-1);
  if (!last) return insertAt(source, list.pos, text);
  if (list.hasTrailingComma) {
    return insertAt(source, afterComments(source, list.end), `\n${text},`);
  }
  // The comma goes before a comment on the last entry, and the new entry after it.
  const withEntry = insertAt(source, afterComments(source, last.end), `\n${text}`);
  return insertAt(withEntry, last.end, ',');
}

/** The value inside `(...)`, `... as const` and `... satisfies T`. */
function unwrap(node: ts.Expression): ts.Expression {
  return ts.isParenthesizedExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isSatisfiesExpression(node)
    ? unwrap(node.expression)
    : node;
}

/** The value that `const <name> = ...` declares, without `as const`. */
function findConst(file: ts.SourceFile, name: string): ts.Expression | undefined {
  for (const statement of file.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const { name: declared, initializer } of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declared) || declared.text !== name || !initializer) continue;
      return unwrap(initializer);
    }
  }
  return undefined;
}

function findArray(file: ts.SourceFile, name: string): ts.ArrayLiteralExpression | undefined {
  const value = findConst(file, name);
  return value && ts.isArrayLiteralExpression(value) ? value : undefined;
}

const moduleOf = (node: ts.ImportDeclaration | ts.ExportDeclaration) =>
  node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)
    ? node.moduleSpecifier.text
    : undefined;

/** Import a name, beside others from the same module if there are any. */
function addImport(source: string, module: string, name: string, isType = false): string {
  const imports = parse(source).statements.filter(ts.isImportDeclaration);
  const text = isType ? `type ${name}` : name;
  for (const declaration of imports) {
    const clause = declaration.importClause;
    const bindings = clause?.namedBindings;
    if (moduleOf(declaration) !== module || !bindings || !ts.isNamedImports(bindings)) continue;
    if (bindings.elements.some((element) => element.name.text === name)) return source;
    if (clause.phaseModifier !== undefined) continue;
    // Values go before the types, as they are written by hand.
    const firstType = isType ? undefined : bindings.elements.find((element) => element.isTypeOnly);
    return firstType
      ? insertAt(source, firstType.getStart(), `${text}, `)
      : appendToList(source, bindings.elements, text);
  }
  const line = `import { ${text} } from '${module}';\n`;
  const last = imports.at(-1);
  if (!last) return `${line}\n${source}`;
  return insertAt(source, afterComments(source, last.end), `\n${line.trimEnd()}`);
}

/** Import a route and put it at the end of a list in a version's `index.ts`. */
export function addToRouteList(
  source: string,
  entry: { list: string; name: string; module: string },
): string | null {
  const array = findArray(parse(source), entry.list);
  if (!array) return null;
  const isListed = array.elements.some((e) => ts.isIdentifier(e) && e.text === entry.name);
  const listed = isListed ? source : appendToList(source, array.elements, entry.name);
  return addImport(listed, entry.module, entry.name);
}

/** Re-export a module from an `index.ts`. */
export function addExport(source: string, module: string): string {
  const exports = parse(source).statements.filter(ts.isExportDeclaration);
  if (exports.some((e) => !e.exportClause && moduleOf(e) === module)) return source;
  const line = `export * from '${module}';`;
  const last = exports.at(-1);
  if (last) return insertAt(source, afterComments(source, last.end), `\n${line}`);
  return source.trim() ? `${source.trimEnd()}\n${line}\n` : `${line}\n`;
}

export interface ClientMethod {
  name: string;
  /** Schemas and types to import from `@bandwich/api-schemas`. */
  schemas: string[];
  types: string[];
  /** The line in the `ApiClient` interface. */
  signature: string;
  /** The property in the object that `createApiClient()` returns, without a comma. */
  implementation: string;
}

const findInterface = (file: ts.SourceFile) =>
  file.statements.find(
    (s): s is ts.InterfaceDeclaration =>
      ts.isInterfaceDeclaration(s) && s.name.text === 'ApiClient',
  );

function findReturnedObject(file: ts.SourceFile): ts.ObjectLiteralExpression | undefined {
  const factory = file.statements.find(
    (s): s is ts.FunctionDeclaration =>
      ts.isFunctionDeclaration(s) && s.name?.text === 'createApiClient',
  );
  const returned = factory?.body?.statements.find(ts.isReturnStatement)?.expression;
  if (!returned) return undefined;
  const value = unwrap(returned);
  return ts.isObjectLiteralExpression(value) ? value : undefined;
}

const hasName = (name: string) => (node: ts.TypeElement | ts.ObjectLiteralElementLike) =>
  node.name !== undefined && ts.isIdentifier(node.name) && node.name.text === name;

/** Add a method to `client.ts`: the interface, the returned object and the imports. */
export function addClientMethod(source: string, method: ClientMethod): string | null {
  const file = parse(source);
  const declared = findInterface(file)?.members;
  const returned = findReturnedObject(file)?.properties;
  if (!declared || !returned) return null;

  // From the end of the file to the start, so that earlier positions stay right.
  const additions: { position: number; add: (text: string) => string }[] = [];
  if (!returned.some(hasName(method.name))) {
    additions.push({
      position: returned.end,
      add: (text) => appendToList(text, returned, method.implementation),
    });
  }
  if (!declared.some(hasName(method.name))) {
    const position = afterComments(source, declared.at(-1)?.end ?? declared.pos);
    additions.push({ position, add: (text) => insertAt(text, position, `\n${method.signature}`) });
  }
  let result = source;
  for (const { add } of additions.sort((a, b) => b.position - a.position)) result = add(result);

  for (const name of method.schemas) result = addImport(result, '@bandwich/api-schemas', name);
  for (const name of method.types) result = addImport(result, '@bandwich/api-schemas', name, true);
  return result;
}

export interface Mock {
  name: string;
  /** The response schema, to import from `@bandwich/api-schemas`. */
  schema: string;
  /** To import from `../api/index.js`. */
  factory: string;
  /** The property in `mockApi`, without a comma. */
  entry: string;
}

/** Add an entry to the `mockApi` object, and its imports. */
export function addMock(source: string, mock: Mock): string | null {
  const mocks = findConst(parse(source), 'mockApi');
  if (!mocks || !ts.isObjectLiteralExpression(mocks)) return null;
  const added = mocks.properties.some(hasName(mock.name))
    ? source
    : appendToList(source, mocks.properties, mock.entry);
  const withSchema = addImport(added, '@bandwich/api-schemas', mock.schema);
  return addImport(withSchema, '../api/index.js', mock.factory);
}

/** The names in the `ApiClient` interface. */
export function clientMethods(source: string): string[] {
  const members = findInterface(parse(source))?.members ?? [];
  return members.flatMap((m) => (m.name && ts.isIdentifier(m.name) ? [m.name.text] : []));
}

/** The method and path of every `createRoute({ ... })` in a file, where they are plain strings. */
export function routeEndpoints(source: string): { method: string; path: string }[] {
  const endpoints: { method: string; path: string }[] = [];
  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'createRoute'
    ) {
      const config = node.arguments[0];
      const text = (name: string) => {
        if (!config || !ts.isObjectLiteralExpression(config)) return undefined;
        const property = config.properties.filter(ts.isPropertyAssignment).find(hasName(name));
        const value = property && unwrap(property.initializer);
        return value && ts.isStringLiteralLike(value) ? value.text : undefined;
      };
      const method = text('method');
      const path = text('path');
      if (method !== undefined && path !== undefined) endpoints.push({ method, path });
    }
    ts.forEachChild(node, visit);
  };
  visit(parse(source));
  return endpoints;
}

/** The names in both lists of a version's `index.ts`. */
export function routeNames(source: string): string[] {
  const file = parse(source);
  return ['privateRoutes', 'userRoutes'].flatMap((list) =>
    (findArray(file, list)?.elements ?? []).flatMap((e) => (ts.isIdentifier(e) ? [e.text] : [])),
  );
}
