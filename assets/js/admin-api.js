/* Server bootstrap for the admin console. Loaded after data.js before ui.js/admin.js. */
(function () {
  const SN = window.SN = window.SN || {};
  SN.adminApi = {
    async request(path, opts) {
      const options = opts || {};
      const method = (options.method || 'GET').toUpperCase();
      const headers = Object.assign({ 'X-Requested-With': 'SuperNature' }, options.headers || {});
      let body;
      if (options.body !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(options.body); }
      const res = await fetch('/api' + (path.startsWith('/api/') ? path.slice(4) : path), {
        method, headers, body, credentials: 'same-origin'
      });
      const text = await res.text();
      let payload = null;
      if (text) { try { payload = JSON.parse(text); } catch { payload = null; } }
      if (!res.ok) {
        const err = new Error((payload && payload.error && payload.error.message) || ('请求失败（' + res.status + '）'));
        err.status = res.status; err.code = payload && payload.error && payload.error.code;
        throw err;
      }
      return payload || {};
    },
    post(path, body) { return this.request(path, { method: 'POST', body: body || {} }); },
    patch(path, body) { return this.request(path, { method: 'PATCH', body: body || {} }); },
    del(path) { return this.request(path, { method: 'DELETE' }); }
  };

  let boot = null;
  let reachable = false;
  try {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', '/api/admin/bootstrap', false);
    xhr.setRequestHeader('Accept', 'application/json');
    xhr.setRequestHeader('X-Requested-With', 'SuperNature');
    xhr.send(null);
    if (xhr.status === 200) {
      reachable = true;
      boot = JSON.parse(xhr.responseText || 'null');
    } else if (xhr.status === 401 || xhr.status === 403) {
      reachable = true;
    }
  } catch (error) { /* GitHub Pages / offline fallback */ }

  SN.adminServerMode = reachable;
  SN.adminBoot = boot;
  if (boot && boot.data) {
    const data = SN.data = SN.data || {};
    data.admin = boot.data;
    if (boot.data.articles) data.articles = boot.data.articles;
    if (boot.data.zones) data.zones = boot.data.zones;
    if (boot.data.journals) data.journals = boot.data.journals;
    if (boot.data.currentCall !== undefined) data.currentCall = boot.data.currentCall;
  }
})();
