/**
 * A graphics chip as strict as the strictest phone. The browser that runs the tests forgives a name that
 * stands for two things in one program; there are phones that then draw nothing. Runs in the page, before it.
 */
export function strict() {
  const sources = new WeakMap<WebGLShader, string>();
  const refused: string[] = [];
  Object.assign(window, { refused });
  /** What is left of a shader, and what it declares. */
  const declared = (source: string) => {
    const known = new Set<string>();
    const open: boolean[] = [];
    const names = new Map<string, string>();
    const said: string[] = [];
    for (const line of source.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').split('\n')) {
      const [, what, rest = ''] = /^\s*#\s*(\w+)\s*(.*)$/.exec(line) ?? [];
      const on = open.every(Boolean);
      if (what === 'define' && on) known.add(rest.split(/[\s(]/)[0]);
      else if (what === 'ifdef') open.push(known.has(rest.trim()));
      else if (what === 'ifndef') open.push(!known.has(rest.trim()));
      else if (what === 'if') open.push(true);
      else if (what === 'else') open.push(!open.pop());
      else if (what === 'endif') open.pop();
      else if (!what && on) said.push(line);
    }
    for (const [, kind, type, list] of said.join('\n').matchAll(/^\s*(attribute|uniform|varying)\s+(?:(?:highp|mediump|lowp)\s+)?(\w+)\s+([^;{]+);/gm))
      for (const name of list.split(',')) names.set(name.replace(/\[.*/s, '').trim(), kind === 'varying' ? kind : `${kind} ${type}`);
    return names;
  };
  const gl = WebGL2RenderingContext.prototype;
  const { shaderSource, linkProgram, getProgramParameter, getProgramInfoLog } = gl;
  const bad = new WeakMap<WebGLProgram, string>();
  gl.shaderSource = function (shader, source) {
    sources.set(shader, source);
    shaderSource.call(this, shader, source);
  };
  gl.linkProgram = function (program) {
    linkProgram.call(this, program);
    const [a, b] = (this.getAttachedShaders(program) ?? []).map((s) => declared(sources.get(s) ?? ''));
    const clash = [...(a ?? [])].filter(([name, what]) => b?.has(name) && b.get(name) !== what).map(([name, what]) => `${name}: ${what} and ${b!.get(name)}`);
    if (!clash.length) return;
    bad.set(program, clash.join(', '));
    refused.push(clash.join(', '));
  };
  gl.getProgramParameter = function (program, which) {
    return which === this.LINK_STATUS && bad.has(program) ? false : getProgramParameter.call(this, program, which);
  };
  gl.getProgramInfoLog = function (program) {
    return bad.get(program) ?? getProgramInfoLog.call(this, program);
  };
}
