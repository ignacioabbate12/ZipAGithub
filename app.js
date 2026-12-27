/* ZipAGitHub móvil — interfaz */
{
  const Z = window.ZipCore;
  const $ = id => document.getElementById(id);
  const CLAVE = 'zipagithub.config';

  const estado = { nombre: '', archivos: [], raiz: null, sel: new Set(), nodos: [] };

  /* --------------------------- configuración --------------------------- */
  function leerCfg() {
    try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch (e) { return {}; }
  }
  function guardarCfg() {
    const cfg = { repo: $('repo').value.trim(), rama: $('rama').value.trim(),
                  carpetaRepo: $('carpetaRepo').value.trim(), recordar: $('recordar').checked,
                  repos: leerCfg().repos || [] };
    if ($('recordar').checked) cfg.token = $('token').value.trim();
    try { localStorage.setItem(CLAVE, JSON.stringify(cfg)); } catch (e) { /* sin almacenamiento */ }
    mostrarEstadoCfg();
  }
  function llenarRepos(lista) {
    const dl = $('repos');
    dl.replaceChildren(...lista.map(r => { const o = document.createElement('option'); o.value = r; return o; }));
  }
  function mostrarEstadoCfg() {
    const ok = $('token').value.trim() && $('repo').value.trim();
    $('estadoConfig').textContent = ok ? `✓ ${$('repo').value.trim()}` : '';
  }
  {
    const cfg = leerCfg();
    $('repo').value = cfg.repo || '';
    $('rama').value = cfg.rama || '';
    $('carpetaRepo').value = cfg.carpetaRepo || '';
    $('token').value = cfg.token || '';
    $('recordar').checked = !!cfg.recordar;
    llenarRepos(cfg.repos || []);
    $('config').open = !(cfg.token && cfg.repo);
    mostrarEstadoCfg();
  }
  ['repo', 'rama', 'carpetaRepo', 'token', 'recordar'].forEach(id => $(id).addEventListener('change', guardarCfg));

  /* -------------------------------- log -------------------------------- */
  function log(msg, clase) {
    const d = document.createElement('div');
    d.textContent = msg;
    if (clase) d.className = clase;
    else if (msg.startsWith('✔')) d.className = 'ok';
    else if (msg.startsWith('✖') || msg.startsWith('⚠')) d.className = 'mal';
    $('log').append(d);
    $('log').scrollTop = $('log').scrollHeight;
  }
  function limpiarLog() {
    $('log').replaceChildren();
    $('resultado').hidden = true;
    $('progreso').hidden = true;
  }

  /* ------------------------------- ZIP --------------------------------- */
  async function cargarZip(archivo) {
    limpiarLog();
    $('zonaTitulo').textContent = 'Leyendo…';
    $('zonaDetalle').textContent = archivo.name;
    try {
      const { archivos, raiz } = Z.leerZip(await archivo.arrayBuffer());
      if (!archivos.length) throw new Error('El zip no contiene archivos.');
      estado.nombre = archivo.name.replace(/\.zip$/i, '');
      estado.archivos = archivos;
      estado.raiz = raiz;
      estado.sel = new Set(archivos.map(a => a.ruta));
      $('zona').classList.add('lista');
      $('zonaTitulo').textContent = archivo.name;
      $('zonaDetalle').textContent = `${archivos.length} archivos` +
        (raiz ? ` · se quitó la carpeta «${raiz}/» que envolvía todo` : '') + ' · tocá para cambiar';
      $('mensaje').placeholder = `Actualización desde ${archivo.name}`;
      $('guardarLocal').hidden = !('showDirectoryPicker' in window);
      dibujarArbol();
    } catch (e) {
      estado.archivos = [];
      $('zona').classList.remove('lista');
      $('zonaTitulo').textContent = 'Tocá para elegir un .zip';
      $('zonaDetalle').textContent = 'Desde Descargas, WhatsApp, Drive…';
      $('arbol').replaceChildren();
      log(`✖ ${e.message}`);
      actualizarCuenta();
    }
  }
  $('zip').addEventListener('change', e => { const f = e.target.files[0]; if (f) cargarZip(f); e.target.value = ''; });

  /* ------------------------------ árbol -------------------------------- */
  function construir() {
    const raiz = { nombre: '', carpetas: new Map(), archivos: [] };
    for (const a of estado.archivos) {
      const partes = a.ruta.split('/');
      let n = raiz;
      for (let i = 0; i < partes.length - 1; i++) {
        if (!n.carpetas.has(partes[i])) {
          n.carpetas.set(partes[i], { nombre: partes[i], ruta: partes.slice(0, i + 1).join('/'), carpetas: new Map(), archivos: [] });
        }
        n = n.carpetas.get(partes[i]);
      }
      n.archivos.push(a);
    }
    return raiz;
  }

  function rutasDe(nodo) {
    let r = nodo.archivos.map(a => a.ruta);
    for (const c of nodo.carpetas.values()) r = r.concat(rutasDe(c));
    return r;
  }

  function fila(nombre, detalle, conFlecha) {
    const d = document.createElement('div');
    d.className = 'it';
    if (conFlecha) {
      const f = document.createElement('span');
      f.className = 'fl'; f.textContent = '▸'; f.setAttribute('aria-hidden', 'true');
      d.append(f);
    }
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    const n = document.createElement('span');
    n.className = 'n'; n.textContent = nombre;
    const t = document.createElement('span');
    t.className = 't'; t.textContent = detalle;
    d.append(cb, n, t);
    return { d, cb, n };
  }

  function dibujarNodo(nodo, cont) {
    const carpetas = [...nodo.carpetas.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
    for (const c of carpetas) {
      const total = rutasDe(c).length;
      const { d, cb, n } = fila(c.nombre + '/', `${total}`, true);
      const hijos = document.createElement('div');
      hijos.className = 'hijos';
      const abierta = () => d.querySelector('.fl').style.transform = hijos.hidden ? '' : 'rotate(90deg)';
      hijos.hidden = cont !== $('arbol');  // las subcarpetas empiezan cerradas
      abierta();
      const alternar = () => { hijos.hidden = !hijos.hidden; abierta(); };
      d.querySelector('.fl').addEventListener('click', alternar);
      n.addEventListener('click', alternar);
      n.style.cursor = 'pointer';
      cb.addEventListener('change', () => {
        rutasDe(c).forEach(r => cb.checked ? estado.sel.add(r) : estado.sel.delete(r));
        refrescar();
      });
      estado.nodos.push({ cb, nodo: c });
      cont.append(d, hijos);
      dibujarNodo(c, hijos);
    }
    for (const a of nodo.archivos) {
      const { d, cb } = fila(a.ruta.split('/').pop(), Z.tamLegible(a.tam), false);
      cb.dataset.ruta = a.ruta;
      cb.addEventListener('change', () => {
        cb.checked ? estado.sel.add(a.ruta) : estado.sel.delete(a.ruta);
        refrescar();
      });
      d.addEventListener('click', e => { if (e.target !== cb) { cb.checked = !cb.checked; cb.dispatchEvent(new Event('change')); } });
      cont.append(d);
    }
  }

  function dibujarArbol() {
    estado.nodos = [];
    const cont = $('arbol');
    cont.replaceChildren();
    dibujarNodo(construir(), cont);
    $('barraArbol').hidden = false;
    refrescar();
  }

  function refrescar() {
    $('arbol').querySelectorAll('input[data-ruta]').forEach(cb => { cb.checked = estado.sel.has(cb.dataset.ruta); });
    for (const { cb, nodo } of estado.nodos) {
      const r = rutasDe(nodo);
      const m = r.filter(x => estado.sel.has(x)).length;
      cb.checked = m === r.length;
      cb.indeterminate = m > 0 && m < r.length;
    }
    actualizarCuenta();
  }

  function actualizarCuenta() {
    const n = estado.sel.size, t = estado.archivos.length;
    $('cuenta').textContent = t ? `${n} de ${t} marcados` : '';
    $('subir').disabled = n === 0;
    $('subir').textContent = n ? `Subir ${n} archivo${n === 1 ? '' : 's'} a GitHub` : 'Subir a GitHub';
  }

  $('todo').addEventListener('click', () => { estado.sel = new Set(estado.archivos.map(a => a.ruta)); refrescar(); });
  $('nada').addEventListener('click', () => { estado.sel.clear(); refrescar(); });

  /* ---------------------- guardar en el teléfono ----------------------- */
  $('guardarLocal').addEventListener('click', async () => {
    try {
      const base = await window.showDirectoryPicker({ mode: 'readwrite' });
      const carpeta = await base.getDirectoryHandle(estado.raiz || estado.nombre, { create: true });
      limpiarLog();
      let n = 0;
      for (const a of estado.archivos) {
        const partes = a.ruta.split('/');
        let dir = carpeta;
        for (const p of partes.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
        const fh = await dir.getFileHandle(partes[partes.length - 1], { create: true });
        const w = await fh.createWritable();
        await w.write(await a.leer());
        await w.close();
        n++;
      }
      log(`✔ ${n} archivos guardados en la carpeta «${carpeta.name}»`);
    } catch (e) {
      if (e.name !== 'AbortError') log(`✖ No se pudo guardar: ${e.message}`);
    }
  });

  /* ------------------------------ subir -------------------------------- */
  $('cargarRepos').addEventListener('click', async () => {
    const token = $('token').value.trim();
    if (!token) { $('token').focus(); log('⚠ Primero pegá tu token de GitHub.'); return; }
    $('cargarRepos').disabled = true;
    try {
      const lista = await Z.crearGitHub(token).misRepos();
      llenarRepos(lista);
      const cfg = leerCfg(); cfg.repos = lista;
      try { localStorage.setItem(CLAVE, JSON.stringify(cfg)); } catch (e) { /* nada */ }
      log(`✔ ${lista.length} repositorios cargados. Tocá el campo «Repositorio» para elegir.`);
      $('repo').focus();
    } catch (e) {
      log(`✖ ${mensajeError(e)}`);
    } finally {
      $('cargarRepos').disabled = false;
    }
  });

  function mensajeError(e) {
    const pistas = { 401: ' → El token es inválido o expiró.',
                     403: ' → El token no tiene permiso de escritura (Contents: Read and write).' };
    return e.message + (pistas[e.status] || '');
  }

  $('subir').addEventListener('click', async () => {
    const token = $('token').value.trim(), repo = $('repo').value.trim();
    if (!token || !repo) {
      $('config').open = true;
      (token ? $('repo') : $('token')).focus();
      log('⚠ Completá el token y el repositorio en la configuración.');
      return;
    }
    const borrar = $('borrar').checked;
    if (borrar) {
      const donde = $('carpetaRepo').value.trim();
      const ok = window.confirm('Se van a BORRAR del repositorio los archivos que no estén en el zip' +
        (donde ? ` (solo dentro de «${donde}»)` : '') + '.\nLos que solo desmarcaste NO se borran.\n\n¿Seguir?');
      if (!ok) return;
    }
    guardarCfg();
    limpiarLog();
    const seleccion = estado.archivos.filter(a => estado.sel.has(a.ruta));
    const prog = $('progreso');
    prog.hidden = false; prog.value = 0;
    $('subir').disabled = true;
    try {
      log(`Subiendo ${seleccion.length} archivos…`);
      const url = await Z.subir(Z.crearGitHub(token), {
        repo, rama: $('rama').value, carpetaRepo: $('carpetaRepo').value,
        mensaje: $('mensaje').value.trim() || `Actualización desde ${estado.nombre}.zip`,
        borrarSobrantes: borrar, archivos: seleccion,
        locales: estado.archivos.map(a => a.ruta),
        log, progreso: (a, b) => { prog.max = b; prog.value = a; },
      });
      if (url && url.startsWith('https://')) { $('resultado').href = url; $('resultado').hidden = false; }
    } catch (e) {
      log(`✖ ${mensajeError(e)}`);
    } finally {
      $('subir').disabled = estado.sel.size === 0;
    }
  });

  /* ------------- zip compartido desde otra app (Android) --------------- */
  (async () => {
    if (!new URLSearchParams(location.search).has('compartido') || !('caches' in window)) return;
    history.replaceState(null, '', location.pathname);
    try {
      const cache = await caches.open('compartido');
      const r = await cache.match('compartido.zip');
      if (!r) return;
      const nombre = decodeURIComponent(r.headers.get('X-Nombre') || 'compartido.zip');
      const blob = await r.blob();
      await cache.delete('compartido.zip');
      cargarZip(new File([blob], nombre, { type: 'application/zip' }));
    } catch (e) {
      log(`✖ No pude abrir el zip compartido: ${e.message}`);
    }
  })();

  /* --------------------------- app instalable -------------------------- */
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => { /* funciona igual sin esto */ });
  }
}
