/* ============================================================
   Super Nature — data layer
   ------------------------------------------------------------
   Server mode (window.SN.apiMode): bootstrap state comes from
   /api/bootstrap; mutations are persisted through the REST API.
   Local mode (GitHub Pages design mirror): versioned localStorage.
   ============================================================ */
(function () {
  const SN = window.SN = window.SN || {};
  const data = SN.data;
  const KEY = 'sn_super_nature_state_v1';
  const SCHEMA_VERSION = 1;
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const apiMode = !!SN.apiMode;

  const defaultFavorites = ['a1', 'a4', 'a7', 'a9', 'a14'];
  const defaultFollows = ['palala', 'heimao', 'jingling'];

  function seed() {
    return {
      schemaVersion: SCHEMA_VERSION,
      favorites: defaultFavorites.slice(),
      follows: defaultFollows.slice(),
      reactions: {},
      comments: {},
      callSubmissions: [],
      identities: null,
      articleAuthors: {},
      blocks: []
    };
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return seed();
    const base = seed();
    let state = Object.assign(base, raw);
    if (!Array.isArray(state.favorites)) state.favorites = defaultFavorites.slice();
    if (!Array.isArray(state.follows)) state.follows = defaultFollows.slice();
    if (!state.reactions || typeof state.reactions !== 'object') state.reactions = {};
    if (!state.comments || typeof state.comments !== 'object') state.comments = {};
    if (!Array.isArray(state.callSubmissions)) state.callSubmissions = [];
    if (!Array.isArray(state.blocks)) state.blocks = [];
    if (state.identities && !Array.isArray(state.identities)) state.identities = null;
    if (!state.articleAuthors || typeof state.articleAuthors !== 'object') state.articleAuthors = {};
    state.schemaVersion = SCHEMA_VERSION;
    return state;
  }

  function load() {
    try { return normalize(JSON.parse(localStorage.getItem(KEY) || 'null')); }
    catch (e) { return seed(); }
  }
  let state = apiMode && SN.initialState ? normalize(SN.initialState) : load();

  function save() {
    if (apiMode) return;
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore quota/privacy errors */ }
  }

  function applyToData() {
    if (apiMode) return;
    if (state.identities && Array.isArray(state.identities)) data.identities = clone(state.identities);
    if (state.articleAuthors) {
      Object.keys(state.articleAuthors).forEach((id) => {
        const a = data.articles.find((x) => x.id === id);
        if (a) a.author.name = state.articleAuthors[id];
      });
    }
  }
  applyToData();

  function rollbackRestore(old) {
    state = old;
    save();
  }
  function failToast(error, fallback) {
    const msg = (error && error.message) || fallback || '保存失败，请稍后重试';
    if (SN.toast) SN.toast(msg);
  }
  function articleById(id) {
    return (data.articles || []).find((a) => a.id === id || a.no === id) || null;
  }

  const store = {
    schemaVersion: SCHEMA_VERSION,
    key: KEY,
    apiMode,
    exportState: () => clone(state),

    /* ---------- favorites ---------- */
    getFavorites: () => state.favorites.slice(),
    isFavorite: (id) => state.favorites.includes(id),
    toggleFavorite(id) {
      const before = clone(state);
      const i = state.favorites.indexOf(id);
      const next = i < 0;
      if (next) state.favorites.push(id); else state.favorites.splice(i, 1);
      save();
      if (apiMode) {
        SN.api.post('/api/articles/' + encodeURIComponent(id) + '/favorite', {}).then((res) => {
          const should = !!res.saved;
          const idx = state.favorites.indexOf(id);
          if (should && idx < 0) state.favorites.push(id);
          if (!should && idx >= 0) state.favorites.splice(idx, 1);
          save();
        }).catch((error) => { rollbackRestore(before); failToast(error); });
      }
      return next;
    },
    removeFavorite(id) {
      const before = clone(state);
      state.favorites = state.favorites.filter((x) => x !== id);
      save();
      if (apiMode && before.favorites.includes(id)) {
        SN.api.post('/api/articles/' + encodeURIComponent(id) + '/favorite', {})
          .catch((error) => { rollbackRestore(before); failToast(error); });
      }
    },

    /* ---------- follows / subscriptions ---------- */
    getFollows: () => state.follows.slice(),
    isFollowing: (id) => state.follows.includes(id),
    setFollow(id, on) {
      if (!id) return false;
      const before = clone(state);
      const has = state.follows.includes(id);
      if (on && !has) state.follows.push(id);
      if (!on && has) state.follows = state.follows.filter((x) => x !== id);
      save();
      if (apiMode && has !== !!on) {
        const req = on ? SN.api.post('/api/users/' + encodeURIComponent(id) + '/follow', {})
          : SN.api.del('/api/users/' + encodeURIComponent(id) + '/follow');
        req.catch((error) => { rollbackRestore(before); failToast(error); });
      }
      return !!on;
    },
    toggleFollow(id) {
      const next = !state.follows.includes(id);
      return this.setFollow(id, next);
    },
    followTargetOfAuthor(author) {
      if (!author) return null;
      if (author.kind === 'self') {
        if (author.id) return author.id;
        const u = Object.values(data.users || {}).find((x) => x.name === author.name);
        return u ? u.id : null;
      }
      const identity = (data.identities || []).find((i) => i.id === author.id || i.id === author.identityId);
      return identity ? identity.owner : (author.owner || null);
    },

    /* ---------- blocks ---------- */
    getBlocks: () => state.blocks.slice(),
    isBlocked: (id) => state.blocks.includes(id),
    toggleBlock(id) {
      const before = clone(state);
      const next = !state.blocks.includes(id);
      if (next) state.blocks.push(id); else state.blocks = state.blocks.filter((x) => x !== id);
      save();
      if (apiMode) {
        const req = next ? SN.api.post('/api/users/' + encodeURIComponent(id) + '/block', {})
          : SN.api.del('/api/users/' + encodeURIComponent(id) + '/block');
        req.catch((error) => { rollbackRestore(before); failToast(error); });
      }
      return next;
    },
    async unblock(id) {
      if (!id || !state.blocks.includes(id)) return false;
      const before = clone(state);
      state.blocks = state.blocks.filter((x) => x !== id);
      save();
      if (apiMode) {
        try {
          await SN.api.del('/api/users/' + encodeURIComponent(id) + '/block');
        } catch (error) {
          rollbackRestore(before);
          failToast(error);
          throw error;
        }
      }
      return true;
    },

    /* ---------- article reactions ---------- */
    stats(article) {
      if (!article) return { me: null, up: 0, down: 0 };
      const r = state.reactions[article.id];
      if (r && Number.isFinite(r.up) && Number.isFinite(r.down)) return { me: r.me || null, up: r.up, down: r.down };
      return { me: null, up: article.up || 0, down: article.down || 0 };
    },
    toggleReaction(articleId, type, baseUp, baseDown) {
      const before = clone(state);
      let r = state.reactions[articleId];
      if (!r) r = { me: null, up: Number(baseUp) || 0, down: Number(baseDown) || 0 };
      const old = clone(r);
      if (r.me === type) {
        if (type === 'up') r.up = Math.max(0, r.up - 1); else r.down = Math.max(0, r.down - 1);
        r.me = null;
      } else {
        if (r.me === 'up') r.up = Math.max(0, r.up - 1);
        if (r.me === 'down') r.down = Math.max(0, r.down - 1);
        if (type === 'up') r.up += 1; else r.down += 1;
        r.me = type;
      }
      state.reactions[articleId] = r;
      const article = articleById(articleId);
      if (article) { article.up = r.up; article.down = r.down; }
      save();
      if (apiMode) {
        SN.api.post('/api/articles/' + encodeURIComponent(articleId) + '/react', { type }).then((res) => {
          const current = state.reactions[articleId] || r;
          current.me = res.me || null;
          current.up = Number(res.up) || 0;
          current.down = Number(res.down) || 0;
          state.reactions[articleId] = current;
          const a = articleById(articleId);
          if (a) { a.up = current.up; a.down = current.down; a.score = res.score; if (res.quality) a.qualityState = res.quality; }
          save();
        }).catch((error) => {
          state.reactions[articleId] = old;
          if (article) { article.up = old.up; article.down = old.down; }
          rollbackRestore(before);
          failToast(error);
        });
      }
      return { me: r.me, up: r.up, down: r.down };
    },

    /* ---------- quarterly call submissions ---------- */
    getCallSubmissions: () => state.callSubmissions.slice(),
    isCallSubmitted: (id) => state.callSubmissions.includes(id),
    submitCall(id) {
      if (!state.callSubmissions.includes(id)) state.callSubmissions.push(id);
      save();
      if (apiMode) {
        const call = data.currentCall;
        if (!call || !call.id) { failToast(null, '当前没有可应征的季刊'); return false; }
        SN.api.post('/api/journals/' + encodeURIComponent(call.id) + '/submissions', { articleId: id })
          .catch((error) => {
            state.callSubmissions = state.callSubmissions.filter((x) => x !== id);
            save();
            failToast(error);
          });
      }
      return true;
    },

    /* ---------- comments (scoped: article:a1 / channel:p1) ---------- */
    getComments(scope, fallback) {
      if (Object.prototype.hasOwnProperty.call(state.comments, scope)) return clone(state.comments[scope]);
      return clone(fallback || []);
    },
    setComments(scope, comments) {
      state.comments[scope] = clone(comments);
      save();
      // In server mode the interactive comment UI writes through the dedicated
      // /api/.../comments endpoints. This method remains as a local cache fallback
      // for the static design mirror.
    },

    /* ---------- identities / author names (legacy local mode) ---------- */
    saveIdentities(identities) {
      if (!apiMode) {
        state.identities = clone(identities);
        data.identities = clone(identities);
        save();
      }
    },
    saveArticleAuthors(articles) {
      if (!apiMode) {
        (articles || []).forEach((a) => { state.articleAuthors[a.id] = a.author.name; });
        save();
      }
    }
  };

  SN.store = store;
  SN.store.migrate = function (raw) {
    if (!raw || typeof raw !== 'object') return seed();
    return normalize(raw);
  };
})();
