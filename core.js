/* ZipAGitHub móvil — lógica (sin interfaz).
   Lee el .zip con la descompresión nativa del navegador y sube a GitHub
   con la API de Git (un solo commit). Sin librerías externas. */
(function (global) {
  'use strict';

  const API = 'https://api.github.com';
  const IGNORAR_NOMBRES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini']);
  const IGNORAR_CARPETAS = new Set(['.git', '__MACOSX']);
  const MAX_BYTES = 100 * 1024 * 1024;

  /* ------------------------------ ZIP ------------------------------ */

  function partesValidas(nombre) {
    const partes = nombre.replace(/\\/g, '/').split('/').filter(p => p && p !== '.');
    if (!partes.length || partes.includes('..') || /:$/.test(partes[0])) return null;
    if (IGNORAR_NOMBRES.has(partes[partes.length - 1])) return null;
    if (partes.some(p => IGNORAR_CARPETAS.has(p))) return null;
    return partes;
  }

  /** Lee el índice del zip. Devuelve {archivos:[{ruta, tam, ejecutable, leer()}], raiz} */
  function leerZip(buffer) {
    const u8 = new Uint8Array(buffer);
    const dv = new DataView(buffer);
    // Fin del directorio central (buscando desde el final)
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65535); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('El archivo no es un zip válido.');
    let total = dv.getUint16(eocd + 10, true);
    let pos = dv.getUint32(eocd + 16, true);
    if (total === 0xffff || pos === 0xffffffff) {
      throw new Error('Este zip es demasiado grande (formato ZIP64), no está soportado en el celular.');
    }
    const utf8 = new TextDecoder('utf-8');
    const entradas = [];
    for (let n = 0; n < total; n++) {
      if (dv.getUint32(pos, true) !== 0x02014b50) throw new Error('El zip está dañado.');
      const flags = dv.getUint16(pos + 8, true);
      const metodo = dv.getUint16(pos + 10, true);
      const comprimido = dv.getUint32(pos + 20, true);
      const tam = dv.getUint32(pos + 24, true);
      const lNombre = dv.getUint16(pos + 28, true);
      const lExtra = dv.getUint16(pos + 30, true);
      const lComent = dv.getUint16(pos + 32, true);
      const atributos = dv.getUint32(pos + 38, true);
      const local = dv.getUint32(pos + 42, true);
      const nombre = utf8.decode(u8.subarray(pos + 46, pos + 46 + lNombre));
      pos += 46 + lNombre + lExtra + lComent;
      if (nombre.endsWith('/')) continue;
      const partes = partesValidas(nombre);
      if (!partes) continue;
      entradas.push({ partes, tam, flags, metodo, comprimido, local,
                      ejecutable: ((atributos >>> 16) & 0o111) !== 0 });
    }
    // Si todo está dentro de una única carpeta raíz, quitarla
    let raiz = null;
    const raices = new Set(entradas.map(e => e.partes[0]));
    if (raices.size === 1 && entradas.length && entradas.every(e => e.partes.length > 1)) {
      raiz = [...raices][0];
      entradas.forEach(e => { e.partes = e.partes.slice(1); });
    }
    const archivos = entradas.map(e => ({
      ruta: e.partes.join('/'),
      tam: e.tam,
      ejecutable: e.ejecutable,
      leer: () => extraer(buffer, dv, e),
    }));
    archivos.sort((a, b) => a.ruta.localeCompare(b.ruta));
    return { archivos, raiz };
  }

  async function extraer(buffer, dv, e) {
    if (e.flags & 1) throw new Error('El zip tiene contraseña: no se puede abrir.');
    if (dv.getUint32(e.local, true) !== 0x04034b50) throw new Error('El zip está dañado.');
    const inicio = e.local + 30 + dv.getUint16(e.local + 26, true) + dv.getUint16(e.local + 28, true);
    const datos = new Uint8Array(buffer, inicio, e.comprimido);
    if (e.metodo === 0) return datos.slice();
    if (e.metodo !== 8) throw new Error('Formato de compresión no soportado.');
    const flujo = new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(flujo).arrayBuffer());
  }

  /* --------------------------- utilidades -------------------------- */

  async function gitBlobSha(datos) {
    const cab = new TextEncoder().encode(`blob ${datos.length}\0`);
    const todo = new Uint8Array(cab.length + datos.length);
    todo.set(cab); todo.set(datos, cab.length);
    const h = new Uint8Array(await crypto.subtle.digest('SHA-1', todo));
    return [...h].map(b => b.toString(16).padStart(2, '0')).join('');
  }

  function aBase64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) {
      s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    }
    return btoa(s);
  }

  function tamLegible(n) {
    const u = ['B', 'KB', 'MB', 'GB'];
    let i = 0;
    while (n >= 1024 && i < 3) { n /= 1024; i++; }
    return i ? `${n.toFixed(1)} ${u[i]}` : `${n} B`;
  }

  /* ----------------------------- GitHub ---------------------------- */

  class GitHubError extends Error {
    constructor(status, mensaje) { super(`GitHub ${status}: ${mensaje}`); this.status = status; }
  }

  function crearGitHub(token, fetchFn = global.fetch.bind(global)) {
    async function req(metodo, ruta, datos) {
      let r;
      try {
        r = await fetchFn(API + ruta, {
          method: metodo,
          headers: {
            Authorization: `Bearer ${token.trim()}`,
            Accept: 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            ...(datos ? { 'Content-Type': 'application/json' } : {}),
          },
          body: datos ? JSON.stringify(datos) : undefined,
          cache: 'no-store',
        });
      } catch (e) {
        throw new GitHubError(0, 'Sin conexión a internet');
      }
      const txt = await r.text();
      let json = {};
      try { json = txt ? JSON.parse(txt) : {}; } catch (e) { json = { message: txt }; }
      if (!r.ok) throw new GitHubError(r.status, json.message || r.statusText);
      return json;
    }
    async function misRepos() {
      const repos = [];
      for (let p = 1; p <= 10; p++) {
        const lote = await req('GET', `/user/repos?per_page=100&page=${p}&sort=updated`);
        if (!lote.length) break;
        lote.forEach(r => { if (!r.permissions || r.permissions.push) repos.push(r.full_name); });
      }
      return repos;
    }
    return { req, misRepos };
  }

  /**
   * Sube `archivos` [{ruta, ejecutable, leer()}] en un solo commit.
   * `locales`: todas las rutas del zip (para decidir qué borrar si borrarSobrantes).
   */
  async function subir(gh, { repo, rama = '', carpetaRepo = '', mensaje = 'Actualización',
                             borrarSobrantes = false, archivos, locales,
                             log = () => {}, progreso = () => {} }) {
    repo = repo.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/^\/+|\/+$/g, '');
    const prefijo = carpetaRepo.trim().replace(/^\/+|\/+$/g, '');
    const enRepo = r => (prefijo ? `${prefijo}/${r}` : r);
    const enc = s => s.split('/').map(encodeURIComponent).join('/');

    let info;
    try { info = await gh.req('GET', `/repos/${repo}`); }
    catch (e) {
      if (e.status === 404) throw new GitHubError(404, `No encuentro «${repo}» o el token no tiene acceso.`);
      throw e;
    }
    rama = rama.trim() || info.default_branch;
    log(`Repositorio ${repo}, rama «${rama}»`);

    let ref;
    try { ref = await gh.req('GET', `/repos/${repo}/git/ref/heads/${enc(rama)}`); }
    catch (e) {
      if (e.status === 409) {
        const primero = archivos.find(a => a.tam <= MAX_BYTES) || archivos[0];
        log('El repositorio está vacío: creando el primer commit…');
        await gh.req('PUT', `/repos/${repo}/contents/${enc(enRepo(primero.ruta))}`, {
          message: mensaje, branch: rama, content: aBase64(await primero.leer()) });
        ref = await gh.req('GET', `/repos/${repo}/git/ref/heads/${enc(rama)}`);
      } else if (e.status === 404) {
        const base = await gh.req('GET', `/repos/${repo}/git/ref/heads/${enc(info.default_branch)}`);
        log(`La rama «${rama}» no existe: la creo desde «${info.default_branch}»`);
        ref = await gh.req('POST', `/repos/${repo}/git/refs`,
                           { ref: `refs/heads/${rama}`, sha: base.object.sha });
      } else throw e;
    }

    const padre = ref.object.sha;
    const commit = await gh.req('GET', `/repos/${repo}/git/commits/${padre}`);
    const arbolBase = commit.tree.sha;
    const arbol = await gh.req('GET', `/repos/${repo}/git/trees/${arbolBase}?recursive=1`);
    const existentes = new Map(arbol.tree.filter(e => e.type === 'blob').map(e => [e.path, e]));
    if (arbol.truncated && borrarSobrantes) {
      log('⚠ El repo es muy grande: no se borrarán archivos sobrantes.');
      borrarSobrantes = false;
    }

    const entradas = [];
    let nuevos = 0, modificados = 0, iguales = 0, borrados = 0;
    for (let i = 0; i < archivos.length; i++) {
      const a = archivos[i];
      progreso(i + 1, archivos.length);
      const ruta = enRepo(a.ruta);
      if (a.tam > MAX_BYTES) { log(`⚠ ${a.ruta} pesa más de 100 MB, GitHub no lo acepta: se omite`); continue; }
      const datos = await a.leer();
      const modo = a.ejecutable ? '100755' : '100644';
      const previo = existentes.get(ruta);
      if (previo && previo.sha === await gitBlobSha(datos) && previo.mode === modo) { iguales++; continue; }
      const blob = await gh.req('POST', `/repos/${repo}/git/blobs`,
                                { content: aBase64(datos), encoding: 'base64' });
      entradas.push({ path: ruta, mode: modo, type: 'blob', sha: blob.sha });
      if (previo) { modificados++; log(`~ ${ruta}`); } else { nuevos++; log(`+ ${ruta}`); }
    }

    if (borrarSobrantes) {
      const enLocal = new Set((locales || archivos.map(a => a.ruta)).map(enRepo));
      for (const [ruta, e] of existentes) {
        const dentro = !prefijo || ruta.startsWith(prefijo + '/');
        if (dentro && !enLocal.has(ruta)) {
          entradas.push({ path: ruta, mode: e.mode, type: 'blob', sha: null });
          borrados++; log(`- ${ruta}`);
        }
      }
    }

    log(`Nuevos: ${nuevos} · Modificados: ${modificados} · Sin cambios: ${iguales} · Borrados: ${borrados}`);
    if (!entradas.length) { log('✔ No hay cambios: el repositorio ya está actualizado.'); return null; }

    const nuevoArbol = await gh.req('POST', `/repos/${repo}/git/trees`, { base_tree: arbolBase, tree: entradas });
    const nuevoCommit = await gh.req('POST', `/repos/${repo}/git/commits`,
                                     { message: mensaje, tree: nuevoArbol.sha, parents: [padre] });
    await gh.req('PATCH', `/repos/${repo}/git/refs/heads/${enc(rama)}`, { sha: nuevoCommit.sha, force: false });
    const url = nuevoCommit.html_url || `https://github.com/${repo}/commit/${nuevoCommit.sha}`;
    log('✔ Subido.');
    return url;
  }

  const api = { leerZip, gitBlobSha, aBase64, tamLegible, crearGitHub, subir, GitHubError, MAX_BYTES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.ZipCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
