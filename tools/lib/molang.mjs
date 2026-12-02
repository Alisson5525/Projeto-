// Molang estrito: tokenizador, parser e compilador para funcoes JS.
// Usado pelo validador (erros de sintaxe, consultas desconhecidas) e pelo renderizador de preview.
// Semantica do Bedrock: math.sin/cos em graus, booleanos viram 1/0, variavel inexistente = 0.

export const MATH_ARITY = {
  abs: 1, acos: 1, asin: 1, atan: 1, atan2: 2, ceil: 1, clamp: 3, cos: 1, die_roll: 3, die_roll_integer: 3,
  exp: 1, floor: 1, hermite_blend: 1, lerp: 3, lerprotate: 3, ln: 1, max: 2, min: 2, min_angle: 1, mod: 2,
  pi: 0, pow: 2, random: 2, random_integer: 2, round: 1, sin: 1, sqrt: 1, trunc: 1,
};

// Consultas do Bedrock que o addon pode usar (lista conservadora: so as conhecidas e estaveis).
export const KNOWN_QUERIES = new Set([
  'anim_time', 'life_time', 'delta_time', 'all_animations_finished', 'any_animation_finished',
  'get_equipped_item_name', 'is_item_name_any', 'item_is_charged', 'main_hand_item_use_duration',
  'main_hand_item_max_duration', 'property', 'has_property', 'is_on_ground', 'is_in_water', 'is_riding',
  'is_riding_any_entity_of_type', 'is_sneaking', 'is_alive', 'is_spectator', 'has_head_gear', 'target_x_rotation',
  'target_y_rotation', 'body_y_rotation', 'body_x_rotation', 'head_y_rotation', 'head_x_rotation',
  'modified_distance_moved', 'modified_move_speed', 'ground_speed', 'vertical_speed', 'position_delta',
  'position', 'player_level', 'is_moving', 'is_jumping', 'is_sprinting', 'is_swimming', 'is_gliding',
  'is_sleeping', 'is_first_person', 'is_in_ui', 'yaw_speed', 'time_of_day', 'is_using_item', 'health',
  'max_health', 'is_attacking', 'hurt_time', 'is_delayed_attacking', 'eye_target_x_rotation',
  'eye_target_y_rotation', 'camera_rotation', 'distance_from_camera', 'is_invisible', 'is_on_fire',
  'walk_distance', 'is_name_any', 'variant', 'mark_variant', 'skin_id', 'is_baby', 'scale',
  'is_in_water_or_rain', 'has_rider', 'is_enchanted', 'frame_alpha', 'is_emoting', 'actor_count',
]);

const OPS = ['->', '??', '&&', '||', '==', '!=', '<=', '>=', '<', '>', '+', '-', '*', '/', '!', '?', ':', '=', '(', ')', '{', '}', '[', ']', ',', ';', '.'];

export class MolangError extends Error {}

export function tokenize(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] || ''))) {
      let j = i;
      while (j < src.length && /[0-9.]/.test(src[j])) j++;
      if (src[j] === 'f' || src[j] === 'F') j++;
      const raw = src.slice(i, j).replace(/[fF]$/, '');
      if ((raw.match(/\./g) || []).length > 1) throw new MolangError(`numero invalido "${raw}"`);
      out.push({ t: 'num', v: parseFloat(raw), p: i });
      i = j;
      continue;
    }
    if (/[a-zA-Z_]/.test(c)) {
      let j = i;
      while (j < src.length && /[a-zA-Z0-9_]/.test(src[j])) j++;
      out.push({ t: 'id', v: src.slice(i, j), p: i });
      i = j;
      continue;
    }
    if (c === "'") {
      const j = src.indexOf("'", i + 1);
      if (j < 0) throw new MolangError('string sem fechar');
      out.push({ t: 'str', v: src.slice(i + 1, j), p: i });
      i = j + 1;
      continue;
    }
    const op = OPS.find((o) => src.startsWith(o, i));
    if (!op) throw new MolangError(`caractere invalido "${c}" na posicao ${i}`);
    out.push({ t: 'op', v: op, p: i });
    i += op.length;
  }
  out.push({ t: 'eof', p: src.length });
  return out;
}

const NS = { q: 'query', query: 'query', v: 'variable', variable: 'variable', t: 'temp', temp: 'temp', c: 'context', context: 'context', math: 'math' };

/**
 * Parser estrito. Retorna { ast, statements, complex } ou lanca MolangError.
 * opts.allowAssign: permite atribuicoes (scripts de entidade, on_entry...).
 */
export function parse(src, opts = {}) {
  if (typeof src !== 'string') return { ast: { k: 'num', v: Number(src) }, refs: emptyRefs() };
  const toks = tokenize(src);
  let i = 0;
  const refs = emptyRefs();
  const peek = (o = 0) => toks[i + o];
  const isOp = (v, o = 0) => peek(o).t === 'op' && peek(o).v === v;
  const expect = (v) => {
    if (!isOp(v)) throw new MolangError(`esperava "${v}" e achou "${peek().v ?? peek().t}" (pos ${peek().p})`);
    i++;
  };

  function program(endOp) {
    const stmts = [];
    let sawSemi = false;
    while (!(endOp ? isOp(endOp) : peek().t === 'eof')) {
      stmts.push(statement());
      if (isOp(';')) { i++; sawSemi = true; continue; }
      if (endOp ? isOp(endOp) : peek().t === 'eof') break;
      throw new MolangError(`esperava ";" ou fim e achou "${peek().v ?? peek().t}" (pos ${peek().p})`);
    }
    return { k: 'prog', stmts, sawSemi };
  }

  function statement() {
    const tk = peek();
    if (tk.t === 'id' && tk.v === 'return') { i++; return { k: 'return', e: expr() }; }
    if (tk.t === 'id' && (tk.v === 'break' || tk.v === 'continue')) { i++; return { k: tk.v }; }
    if (tk.t === 'id' && tk.v === 'loop' && isOp('(', 1)) {
      i += 2;
      const n = expr();
      expect(',');
      expect('{');
      const body = program('}');
      expect('}');
      expect(')');
      return { k: 'loop', n, body };
    }
    return expr();
  }

  function expr() { return assign(); }

  function assign() {
    const left = nullish();
    if (isOp('=')) {
      if (left.k !== 'var') throw new MolangError(`atribuicao invalida (pos ${peek().p})`);
      if (!opts.allowAssign && left.ns !== 'temp') throw new MolangError(`atribuicao a ${left.ns}.${left.name} nao permitida aqui`);
      if (left.ns !== 'variable' && left.ns !== 'temp') throw new MolangError(`so variaveis aceitam atribuicao (${left.ns})`);
      i++;
      return { k: 'set', target: left, e: assign() };
    }
    return left;
  }

  function nullish() {
    let l = ternary();
    while (isOp('??')) { i++; l = { k: 'nullish', a: l, b: ternary() }; }
    return l;
  }

  function ternary() {
    const c = or();
    if (isOp('?')) {
      i++;
      const a = ternary();
      if (isOp(':')) { i++; return { k: 'cond', c, a, b: ternary() }; }
      return { k: 'cond', c, a, b: { k: 'num', v: 0 } };
    }
    return c;
  }

  const bin = (next, ops) => () => {
    let l = next();
    for (;;) {
      const tk = peek();
      if (tk.t === 'op' && ops.includes(tk.v)) { i++; l = { k: 'bin', op: tk.v, a: l, b: next() }; } else return l;
    }
  };
  const unary = () => {
    if (isOp('!')) { i++; return { k: 'not', e: unary() }; }
    if (isOp('-')) { i++; return { k: 'neg', e: unary() }; }
    return primary();
  };
  const mul = bin(unary, ['*', '/']);
  const add = bin(mul, ['+', '-']);
  const rel = bin(add, ['<', '<=', '>', '>=']);
  const eq = bin(rel, ['==', '!=']);
  const and = bin(eq, ['&&']);
  const or = bin(and, ['||']);

  function primary() {
    const tk = peek();
    if (tk.t === 'num') { i++; return { k: 'num', v: tk.v }; }
    if (tk.t === 'str') { i++; return { k: 'str', v: tk.v }; }
    if (isOp('(')) { i++; const e = expr(); expect(')'); return e; }
    if (isOp('{')) { i++; const body = program('}'); expect('}'); return { k: 'block', body }; }
    if (tk.t === 'id') {
      i++;
      const low = tk.v.toLowerCase();
      if (low === 'true') return { k: 'num', v: 1 };
      if (low === 'false') return { k: 'num', v: 0 };
      if (low === 'this') return { k: 'this' };
      const ns = NS[low];
      if (!ns) {
        // geometry.x / texture.x / material.x / array.x (render controllers)
        if (['geometry', 'texture', 'material', 'array'].includes(low) && isOp('.')) {
          i++;
          const name = peek();
          if (name.t !== 'id') throw new MolangError('nome esperado');
          i++;
          let index;
          if (isOp('[')) { i++; index = expr(); expect(']'); }
          refs.resources.push(`${low}.${name.v}`);
          return { k: 'res', kind: low, name: name.v, index };
        }
        throw new MolangError(`identificador desconhecido "${tk.v}" (pos ${tk.p})`);
      }
      expect('.');
      const nameTk = peek();
      if (nameTk.t !== 'id') throw new MolangError(`nome esperado depois de "${tk.v}." (pos ${nameTk.p})`);
      i++;
      let name = nameTk.v.toLowerCase();
      // variavel com subcampo (v.dir.x)
      while (ns !== 'math' && ns !== 'query' && isOp('.') && peek(1).t === 'id') { i += 2; name += '.' + toks[i - 1].v.toLowerCase(); }
      if (ns === 'math') {
        if (!(name in MATH_ARITY)) throw new MolangError(`math.${name} nao existe`);
        const args = [];
        if (isOp('(')) {
          i++;
          if (!isOp(')')) { do { args.push(expr()); } while (isOp(',') && ++i); }
          expect(')');
        }
        if (args.length !== MATH_ARITY[name]) throw new MolangError(`math.${name} espera ${MATH_ARITY[name]} argumento(s), recebeu ${args.length}`);
        return { k: 'math', name, args };
      }
      if (ns === 'query') {
        refs.queries.add(name);
        const args = [];
        if (isOp('(')) {
          i++;
          if (!isOp(')')) { do { args.push(expr()); } while (isOp(',') && ++i); }
          expect(')');
        }
        if (name === 'property' || name === 'has_property') {
          if (args[0]?.k === 'str') refs.properties.add(args[0].v);
        }
        return { k: 'query', name, args };
      }
      if (ns === 'variable') refs.variables.add(name);
      if (ns === 'context') refs.context.add(name);
      const node = { k: 'var', ns, name };
      if (isOp('->')) { i++; return { k: 'arrow', l: node, r: primary() }; }
      if (isOp('[')) { i++; const index = expr(); expect(']'); return { k: 'index', e: node, index }; }
      return node;
    }
    throw new MolangError(`token inesperado "${tk.v ?? tk.t}" (pos ${tk.p})`);
  }

  const prog = program(null);
  if (peek().t !== 'eof') throw new MolangError(`sobrou texto na expressao (pos ${peek().p})`);
  const complex = prog.sawSemi || prog.stmts.length > 1;
  if (prog.stmts.length > 1 && !prog.sawSemi) throw new MolangError('varias instrucoes sem ";"');
  if (complex && !/;\s*$/.test(src)) throw new MolangError('expressao complexa precisa terminar com ";"');
  if (prog.stmts.length === 0) throw new MolangError('expressao vazia');
  if (prog.stmts.some((s) => s.k === 'set') && !/;\s*$/.test(src)) throw new MolangError('atribuicao precisa terminar com ";"');
  return { ast: prog, refs, complex };
}

function emptyRefs() {
  return { queries: new Set(), properties: new Set(), variables: new Set(), context: new Set(), resources: [] };
}

// ------------------------------------------------------------------ compilador (para o preview)

const D2R = Math.PI / 180;
const MATH = {
  abs: Math.abs, acos: (x) => Math.acos(x) / D2R, asin: (x) => Math.asin(x) / D2R, atan: (x) => Math.atan(x) / D2R,
  atan2: (y, x) => Math.atan2(y, x) / D2R, ceil: Math.ceil, clamp: (v, a, b) => Math.min(Math.max(v, a), b),
  cos: (x) => Math.cos(x * D2R), sin: (x) => Math.sin(x * D2R), exp: Math.exp, floor: Math.floor,
  hermite_blend: (t) => 3 * t * t - 2 * t * t * t, lerp: (a, b, t) => a + (b - a) * t,
  lerprotate: (a, b, t) => { let d = ((b - a) % 360 + 540) % 360 - 180; return a + d * t; },
  ln: Math.log, max: Math.max, min: Math.min, min_angle: (x) => ((x % 360) + 540) % 360 - 180,
  mod: (a, b) => a % b, pi: () => Math.PI, pow: Math.pow, round: Math.round, sqrt: Math.sqrt, trunc: Math.trunc,
  random: (a, b) => a + (b - a) * 0.5, random_integer: (a, b) => Math.round((a + b) / 2),
  die_roll: (n, a, b) => n * (a + b) / 2, die_roll_integer: (n, a, b) => Math.round(n * (a + b) / 2),
};

const num = (x) => (typeof x === 'boolean' ? (x ? 1 : 0) : x);

/**
 * Compila para uma funcao (ctx) => valor. ctx = { vars: Map/obj, temp: {}, query(name, args), resource(kind, name, idx) }.
 */
export function compile(src, opts = {}) {
  if (typeof src === 'number') return () => src;
  if (typeof src === 'boolean') return () => (src ? 1 : 0);
  const { ast } = parse(src, { allowAssign: true, ...opts });
  const RET = {};
  const BRK = {};
  const CONT = {};
  function c(n) {
    switch (n.k) {
      case 'num': { const v = n.v; return () => v; }
      case 'str': { const v = n.v; return () => v; }
      case 'this': return (ctx) => ctx.self ?? 0;
      case 'not': { const e = c(n.e); return (ctx) => (num(e(ctx)) ? 0 : 1); }
      case 'neg': { const e = c(n.e); return (ctx) => -num(e(ctx)); }
      case 'bin': {
        const a = c(n.a), b = c(n.b);
        switch (n.op) {
          case '+': return (ctx) => num(a(ctx)) + num(b(ctx));
          case '-': return (ctx) => num(a(ctx)) - num(b(ctx));
          case '*': return (ctx) => num(a(ctx)) * num(b(ctx));
          case '/': return (ctx) => { const d = num(b(ctx)); return d === 0 ? 0 : num(a(ctx)) / d; };
          case '<': return (ctx) => (num(a(ctx)) < num(b(ctx)) ? 1 : 0);
          case '<=': return (ctx) => (num(a(ctx)) <= num(b(ctx)) ? 1 : 0);
          case '>': return (ctx) => (num(a(ctx)) > num(b(ctx)) ? 1 : 0);
          case '>=': return (ctx) => (num(a(ctx)) >= num(b(ctx)) ? 1 : 0);
          case '==': return (ctx) => (a(ctx) == b(ctx) ? 1 : 0); // eslint-disable-line eqeqeq
          case '!=': return (ctx) => (a(ctx) != b(ctx) ? 1 : 0); // eslint-disable-line eqeqeq
          case '&&': return (ctx) => (num(a(ctx)) && num(b(ctx)) ? 1 : 0);
          case '||': return (ctx) => (num(a(ctx)) || num(b(ctx)) ? 1 : 0);
          default: throw new Error(n.op);
        }
      }
      case 'cond': { const cc = c(n.c), a = c(n.a), b = c(n.b); return (ctx) => (num(cc(ctx)) ? a(ctx) : b(ctx)); }
      case 'nullish': { const a = c(n.a), b = c(n.b); return (ctx) => { const v = a(ctx); return v === undefined || v === null ? b(ctx) : v; }; }
      case 'math': {
        const f = MATH[n.name];
        const args = n.args.map(c);
        if (n.name === 'random' || n.name === 'random_integer') return (ctx) => (ctx.random ? ctx.random(n.name, ...args.map((g) => num(g(ctx)))) : f(...args.map((g) => num(g(ctx)))));
        return (ctx) => f(...args.map((g) => num(g(ctx))));
      }
      case 'query': { const args = n.args.map(c); const name = n.name; return (ctx) => ctx.query(name, args.map((g) => g(ctx))); }
      case 'var': {
        const { ns, name } = n;
        if (ns === 'temp') return (ctx) => ctx.temp[name] ?? 0;
        if (ns === 'context') return (ctx) => ctx.context?.[name] ?? 0;
        return (ctx) => { const v = ctx.vars[name]; return v === undefined ? ctx.undef?.(name) : v; };
      }
      case 'index': { const e = c(n.e); return (ctx) => e(ctx); }
      case 'arrow': return () => 0;
      case 'res': { const idx = n.index ? c(n.index) : null; return (ctx) => ctx.resource?.(n.kind, n.name, idx ? num(idx(ctx)) : undefined); }
      case 'set': {
        const e = c(n.e);
        const { ns, name } = n.target;
        if (ns === 'temp') return (ctx) => { const v = e(ctx); ctx.temp[name] = v; return v; };
        return (ctx) => { const v = e(ctx); ctx.vars[name] = v; return v; };
      }
      case 'block': { const body = c(n.body); return (ctx) => body(ctx); }
      case 'return': { const e = c(n.e); return (ctx) => { RET.v = e(ctx); throw RET; }; }
      case 'break': return () => { throw BRK; };
      case 'continue': return () => { throw CONT; };
      case 'loop': {
        const cnt = c(n.n), body = c(n.body);
        return (ctx) => {
          const k = Math.min(1024, num(cnt(ctx)));
          for (let j = 0; j < k; j++) {
            try { body(ctx); } catch (e) { if (e === BRK) break; if (e === CONT) continue; throw e; }
          }
          return 0;
        };
      }
      case 'prog': {
        const stmts = n.stmts.map(c);
        if (!n.sawSemi && stmts.length === 1) return stmts[0];
        return (ctx) => { for (const s of stmts) s(ctx); return 0; };
      }
      default: throw new Error(`no ${n.k}`);
    }
  }
  const root = c(ast);
  return (ctx) => {
    ctx.temp = {};
    try { return num(root(ctx)) ?? 0; } catch (e) { if (e === RET) return num(RET.v); throw e; }
  };
}
