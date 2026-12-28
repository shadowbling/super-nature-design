/* ============================================================
   Super Nature — local data layer (prototype persistence)
   ------------------------------------------------------------
   IMPORTANT FOR FUTURE AI / DATABASE WORK
   1. This is a versioned envelope, not a bunch of ad-hoc keys.
      Keep `schemaVersion`; never silently rename or delete fields.
   2. Collections are normalized by id/scope (favorites, follows,
      reactions, comments, callSubmissions, identities).
   3. `reactions[*].up/down` are cached counters. In a real backend
      they must be derived from a reaction ledger with one row per
      user + article, not trusted as the source of truth.
   4. IDs and owner references (`identities.owner`, `author.id`) must
      stay stable when moving to SQL/NoSQL. Add a migration function
      for every schema change and test against exported state.
   5. UI-only state must not be persisted here.
   ============================================================ */
(function () {
  const SN = window.SN = window.SN || {};
  const data = SN.data;
  const KEY = 'sn_super_nature_state_v1';
  const SCHEMA_VERSION = 1;
  const clone = (value) => JSON.parse(JSON.stringify(value));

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
    let state = raw;
    if ((state.schemaVersion || 0) < 1) {
      // v0 → v1: keep any legacy keys that already match, fill missing collections.
      state = Object.assign(seed(), state, { schemaVersion: SCHEMA_VERSION });
    }
    if ((state.schemaVersion || 0) > SCHEMA_VERSION) {
      // A newer writer exists. Do not destroy it; this prototype only reads known fields.
      return Object.assign(seed(), state);
    }
    const base = seed();
    state = Object.assign(base, state);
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
  let state = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore quota/privacy errors */ }
  }

  // Apply identity/author persistence before page modules render.
  function applyToData() {
    if (state.identities && Array.isArray(state.identities)) {
      data.identities = clone(state.identities);
    }
    if (state.articleAuthors) {
      Object.keys(state.articleAuthors).forEach((id) => {
        const a = data.articles.find((x) => x.id === id);
        if (a) a.author.name = state.articleAuthors[id];
      });
    }
  }
  applyToData();

  SN.store = {
    schemaVersion: SCHEMA_VERSION,
    key: KEY,
    exportState: () => clone(state),

    /* ---------- favorites ---------- */
    getFavorites: () => state.favorites.slice(),
    isFavorite: (id) => state.favorites.includes(id),
    toggleFavorite(id) {
      const i = state.favorites.indexOf(id);
      if (i >= 0) state.favorites.splice(i, 1); else state.favorites.push(id);
      save();
      return i < 0;
    },
    removeFavorite(id) {
      state.favorites = state.favorites.filter((x) => x !== id);
      save();
    },

    /* ---------- follows / subscriptions ---------- */
    getFollows: () => state.follows.slice(),
    isFollowing: (id) => state.follows.includes(id),
    setFollow(id, on) {
      if (!id) return false;
      const has = state.follows.includes(id);
      if (on && !has) state.follows.push(id);
      if (!on && has) state.follows = state.follows.filter((x) => x !== id);
      save();
      return !!on;
    },
    toggleFollow(id) {
      const next = !state.follows.includes(id);
      if (next) state.follows.push(id); else state.follows = state.follows.filter((x) => x !== id);
      save();
      return next;
    },
    followTargetOfAuthor(author) {
      if (!author) return null;
      if (author.kind === 'self') {
        if (author.id) return author.id;
        const u = Object.values(data.users || {}).find((x) => x.name === author.name);
        return u ? u.id : null;
      }
      const identity = (data.identities || []).find((i) => i.id === author.id);
      return identity ? identity.owner : null;
    },

    /* ---------- blocks ---------- */
    getBlocks: () => state.blocks.slice(),
    isBlocked: (id) => state.blocks.includes(id),
    toggleBlock(id) {
      const next = !state.blocks.includes(id);
      if (next) state.blocks.push(id); else state.blocks = state.blocks.filter((x) => x !== id);
      save();
      return next;
    },

    /* ---------- article reactions ---------- */
    stats(article) {
      if (!article) return { me: null, up: 0, down: 0 };
      const r = state.reactions[article.id];
      if (r && Number.isFinite(r.up) && Number.isFinite(r.down)) {
        return { me: r.me || null, up: r.up, down: r.down };
      }
      return { me: null, up: article.up || 0, down: article.down || 0 };
    },
    toggleReaction(articleId, type, baseUp, baseDown) {
      let r = state.reactions[articleId];
      if (!r) r = { me: null, up: Number(baseUp) || 0, down: Number(baseDown) || 0 };
      if (r.me === type) {
        if (type === 'up') r.up = Math.max(0, r.up - 1);
        else r.down = Math.max(0, r.down - 1);
        r.me = null;
      } else {
        if (r.me === 'up') r.up = Math.max(0, r.up - 1);
        if (r.me === 'down') r.down = Math.max(0, r.down - 1);
        if (type === 'up') r.up += 1; else r.down += 1;
        r.me = type;
      }
      state.reactions[articleId] = r;
      save();
      return { me: r.me, up: r.up, down: r.down };
    },

    /* ---------- quarterly call submissions ---------- */
    getCallSubmissions: () => state.callSubmissions.slice(),
    isCallSubmitted: (id) => state.callSubmissions.includes(id),
    submitCall(id) {
      if (!state.callSubmissions.includes(id)) state.callSubmissions.push(id);
      save();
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
    },

    /* ---------- identities / author names ---------- */
    saveIdentities(identities) {
      state.identities = clone(identities);
      data.identities = clone(identities);
      save();
    },
    saveArticleAuthors(articles) {
      (articles || []).forEach((a) => { state.articleAuthors[a.id] = a.author.name; });
      save();
    }
  };

  /* Expose a migration hook for future schema versions. */
  SN.store.migrate = function (raw, targetVersion) {
    if (!raw || typeof raw !== 'object') return seed();
    if ((targetVersion || SCHEMA_VERSION) > SCHEMA_VERSION) return normalize(raw);
    return normalize(raw);
  };
})();
