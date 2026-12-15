/* ------------------------------------------------------------------------- */
/* Writers for the formats the app reads: the .mef object tree, the SVG      */
/* scene with one `.map-entity` group per object, and config.xml.            */
/* ------------------------------------------------------------------------- */

export function xmlEscape(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const attrs = (obj) => Object.entries(obj)
  .filter(([, v]) => v != null && v !== false)
  .map(([k, v]) => ` ${k}="${xmlEscape(v)}"`)
  .join('');

/** ASCII id part from a name: "Banská Štiavnica" -> "Banska_Stiavnica". */
export function slug(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/* --- .mef ---------------------------------------------------------------- */

/**
 * `tree` is { label, children: [group | object] }. A group is
 * { label, markSymbol, transparent, children }; an object carries `entity`.
 * Group colour and visibility are the common value of their objects or "any".
 */
export function mefDocument({ mapName, mapSymbol, tree, saved, sources }) {
  const lines = [];
  lines.push(`<mapdata${attrs({ mapSymbol, mapName })}>`);
  lines.push('  <signature>');
  lines.push('    <id>mapik</id>');
  lines.push('    <name>Mapík</name>');
  lines.push('    <version>1.0</version>');
  lines.push(`    <copyright>${xmlEscape(`Adrian Sliacky; map data: ${sources}`)}</copyright>`);
  lines.push('    <url>https://mapik.adriansliacky.sk/</url>');
  lines.push(`    <saved>${xmlEscape(saved)}</saved>`);
  lines.push('  </signature>');
  // A branch may name its own swatch colour; it only colours the tree row.
  const agg = (node, key) => {
    if (node.entity || (key === 'nodeColor' && node.nodeColor)) return node[key];
    const values = new Set(node.children.map((child) => agg(child, key)));
    return values.size === 1 ? [...values][0] : 'any';
  };
  const write = (node, depth, tag = 'node') => {
    const pad = '  '.repeat(depth);
    if (node.entity) {
      lines.push(`${pad}<node${attrs({
        label: node.label,
        markLabel: node.markLabel || node.label,
        entity: node.entity,
        markX: node.mark[0].toFixed(1),
        markY: node.mark[1].toFixed(1),
        testLevel: node.testLevel ?? 0,
        markSymbol: node.markSymbol,
        nodeColor: node.nodeColor,
        nodeVisible: node.nodeVisible,
        markVisible: 'hidden',
        nopuzzle: node.nopuzzle ? 'true' : null,
      })}/>`);
      return;
    }
    lines.push(`${pad}<${tag}${attrs({
      label: node.label,
      markSymbol: node.markSymbol || 'legend',
      nodeColor: agg(node, 'nodeColor'),
      nodeVisible: agg(node, 'nodeVisible'),
      markVisible: 'hidden',
      transparent: node.transparent ? 'true' : null,
      sort: node.sort ? 'true' : null,
    })}>`);
    for (const child of node.children) write(child, depth + 1);
    lines.push(`${pad}</${tag}>`);
  };
  write(tree, 1, 'nodelist');
  lines.push('  <drawinglist/>');
  lines.push('</mapdata>');
  return `${lines.join('\n')}\n`;
}

/** Every object of a tree in document order. */
export function treeObjects(tree) {
  const out = [];
  const walk = (node) => {
    if (node.entity) out.push(node);
    else node.children.forEach(walk);
  };
  walk(tree);
  return out;
}

/* --- SVG scene ----------------------------------------------------------- */

/**
 * One object in the scene. Geometry is in absolute map units; the
 * entity-position group is what Poskladaj! moves. `mode` is how
 * MapView.setEntityColor recolours it: "replace" swaps the fill of the
 * shapes marked data-replace-fill, "override" recolours every hex fill and
 * stroke (named colours such as "white" stay), no mode leaves it as drawn.
 */
export function sceneEntity({ entity, mode, body, hidden }) {
  return `<g${attrs({
    class: 'map-entity',
    'data-entity': entity,
    'data-x': '0',
    'data-y': '0',
    'data-color-mode': mode || null,
    style: hidden ? 'display:none' : null,
  })}><g class="entity-position" transform="translate(0 0)"><g class="entity-scale">${body}</g></g></g>`;
}

export function sceneDocument({ key, width, height, entities, title }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" data-map="${key}" stroke-linecap="round" stroke-linejoin="round">\n`
    + `<title>${xmlEscape(title)}</title>\n`
    + `${entities.join('\n')}\n</svg>\n`;
}

/** A filled area that the games recolour. */
export function areaPath(d, { fill, opacity, stroke, width, dash }) {
  return `<path d="${d}" fill="${fill}" data-replace-fill="" data-base-fill="${fill}"${opacity != null ? ` fill-opacity="${opacity}"` : ''} fill-rule="evenodd"${stroke ? ` stroke="${stroke}" stroke-width="${width}"` : ''}${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
}

export function linePath(d, { stroke, width, dash, opacity }) {
  return `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}${opacity != null ? ` stroke-opacity="${opacity}"` : ''}/>`;
}

/* --- config.xml ---------------------------------------------------------- */

const tag = (name, inner) => `\t<${name}>${inner}</${name}>`;
const value = (name, v) => `\t<${name} value="${xmlEscape(v)}"/>`;

export function configDocument({ messages, maps, tests, distance, puzzle, levels }) {
  const out = ['<?xml version="1.0" encoding="UTF-8"?>', '<config>'];
  out.push(value('windowTitle', 'Mapík'));
  out.push(value('helpURL', 'help/index.html'));
  out.push('');
  for (const [name, text] of Object.entries(messages)) {
    if (name.startsWith('distanceAnswer')) continue;
    if (name.endsWith('Title') || name === 'puzzleTollerance' || name === 'puzzleMinSize') out.push(value(name, text));
    else out.push(tag(name, text));
  }
  for (const { min, max, text } of messages.distanceAnswers || []) {
    out.push(`\t<distanceAnswer min="${min}" max="${max}">${text}</distanceAnswer>`);
  }
  out.push('');
  out.push('\t<defaultlevels>');
  for (const level of levels) out.push(`\t\t<level${attrs(level)}/>`);
  out.push('\t</defaultlevels>');
  out.push('');
  out.push('\t<globalMapList>');
  for (const m of maps) out.push(`\t\t<map${attrs({ mapName: m.mapName, dataFileName: m.key, objectFileName: m.key, mapSymbol: m.mapSymbol })}/>`);
  out.push('\t</globalMapList>');
  out.push('\t<newFileMapList>');
  for (const m of maps) out.push(`\t\t<map${attrs({ label: m.label, mapName: m.mapName })}/>`);
  out.push('\t</newFileMapList>');
  /**
   * Traf sa! and Poskladaj! name the object with the test's question noun, not
   * the group's: groups that share one noun lend it, a mixed test asks by
   * name alone.
   */
  const testQuestion = (test) => {
    if (test.question != null) return test.question;
    const nouns = new Set(test.groups.map((g) => g.question ?? ''));
    return nouns.size === 1 ? [...nouns][0] : '';
  };
  const list = (name, entries, ownQuestion = false) => {
    out.push('');
    out.push(`\t<${name}>`);
    for (const entry of entries) {
      if (entry.raw) { out.push(entry.raw); continue; }
      const m = maps.find((x) => x.key === entry.key);
      out.push(`\t\t<map${attrs({ label: m.label, mapName: m.mapName })}>`);
      for (const label of entry.visible || []) out.push(`\t\t\t<visibleNode label="${xmlEscape(label)}"/>`);
      for (const test of entry.tests) {
        out.push(`\t\t\t<test${attrs({ label: test.label, question: ownQuestion ? testQuestion(test) : test.question, answer: test.answer })}>`);
        for (const label of test.visible || []) out.push(`\t\t\t\t<visibleNode label="${xmlEscape(label)}"/>`);
        for (const level of test.levels || []) out.push(`\t\t\t\t<level${attrs(level)}/>`);
        for (const group of test.groups) {
          const head = `\t\t\t\t<group${attrs({ label: group.label, question: group.question })}`;
          if (group.visible?.length) {
            out.push(`${head}>`);
            for (const label of group.visible) out.push(`\t\t\t\t\t<visibleNode label="${xmlEscape(label)}"/>`);
            out.push('\t\t\t\t</group>');
          } else {
            out.push(`${head}/>`);
          }
        }
        out.push('\t\t\t</test>');
      }
      out.push('\t\t</map>');
    }
    out.push(`\t</${name}>`);
  };
  list('testMapList', tests);
  list('distanceMapList', distance, true);
  list('puzzleMapList', puzzle, true);
  out.push('</config>');
  return `${out.join('\n')}\n`;
}
