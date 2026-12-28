/* ============================================================
   Super Nature — API client / server data bootstrap
   Loaded after data.js and before store.js/ui.js.
   The site remains usable as the GitHub Pages design prototype when
   /api is unavailable; production data comes from the Node API.
   ============================================================ */
(function () {
  const SN = window.SN = window.SN || {};
  const API_ROOT = (window.SN_API_ROOT || '/api').replace(/\/$/, '');

  function parseError(payload, fallbackStatus) {
    const err = new Error((payload && payload.error && payload.error.message) || ('请求失败（' + fallbackStatus + '）'));
    err.status = fallbackStatus;
    err.code = payload && payload.error && payload.error.code;
    err.details = payload && payload.error && payload.error.details;
    return err;
  }

  async function request(path, options) {
    const opts = options || {};
    const method = (opts.method || 'GET').toUpperCase();
    const headers = Object.assign({ 'X-Requested-With': 'SuperNature' }, opts.headers || {});
    let body;
    if (opts.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(opts.body);
    }
    const normalized = path.startsWith('/api/') ? path.slice(4) : path;
    let response;
    try {
      response = await fetch(API_ROOT + normalized, {
        method, headers, body, credentials: 'same-origin'
      });
    } catch (error) {
      const e = new Error('无法连接服务器，请稍后重试');
      e.code = 'network_error';
      throw e;
    }
    let payload = null;
    const text = await response.text();
    if (text) {
      try { payload = JSON.parse(text); } catch { payload = null; }
    }
    if (!response.ok) throw parseError(payload, response.status);
    return payload || {};
  }

  function bootstrapSync() {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', API_ROOT + '/bootstrap', false);
      xhr.setRequestHeader('Accept', 'application/json');
      xhr.setRequestHeader('X-Requested-With', 'SuperNature');
      xhr.send(null);
      if (xhr.status < 200 || xhr.status >= 300) return null;
      const text = xhr.responseText || '';
      if (!text) return null;
      return JSON.parse(text);
    } catch (error) {
      return null;
    }
  }

  SN.apiRoot = API_ROOT;
  SN.api = {
    request,
    get: (path) => request(path),
    post: (path, body) => request(path, { method: 'POST', body: body || {} }),
    patch: (path, body) => request(path, { method: 'PATCH', body: body || {} }),
    del: (path, body) => request(path, { method: 'DELETE', body: body === undefined ? undefined : body })
  };

  const boot = bootstrapSync();
  SN.apiMode = !!boot;
  SN.session = boot ? boot.auth : { loggedIn: false, user: null };
  SN.initialState = boot ? boot.state : null;

  if (boot && SN.data) {
    // Server data is authoritative; keep the mock admin object for the still-unmigrated admin UI.
    Object.assign(SN.data, {
      zones: boot.zones,
      users: boot.users,
      people: boot.people || [],
      identities: boot.identities,
      articles: boot.articles,
      journals: boot.journals,
      currentCall: boot.currentCall,
      posts: boot.posts,
      channelReplies: boot.channelReplies,
      notifications: boot.notifications,
      conversations: boot.conversations,
      config: boot.config || {},
      scoring: boot.scoring || {}
    });
    SN.bootstrapMeta = boot._meta || {};
  }
})();
