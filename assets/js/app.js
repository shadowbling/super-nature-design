/* ============================================================
   App shell — chrome, menus, global interactions
   ============================================================ */
(function () {
  const SN = window.SN;
  const body = document.body;
  const page = body.dataset.page || '';
  const navKey = body.dataset.nav || page;

  function chrome() {
    const headerHost = document.getElementById('site-header');
    if (headerHost) headerHost.outerHTML = SN.renderHeader(navKey);
    else document.body.insertAdjacentHTML('afterbegin', SN.renderHeader(navKey));

    // 访客视图：未登录或带 ?guest=1 时，页头不显示已登录用户
    const isGuest = new URLSearchParams(location.search).get('guest') === '1' || !SN.auth.isLoggedIn();
    if (isGuest) {
      const bell = SN.qs('.head-actions a[href="mailbox.html"]');
      if (bell) bell.remove();
      const menu = SN.qs('.usermenu');
      if (menu) menu.outerHTML = '<button class="btn btn--ghost btn--sm" type="button" data-open-login>登录</button>';
    }

    const footerHost = document.getElementById('site-footer');
    if (footerHost) footerHost.outerHTML = SN.renderFooter();
    else document.body.insertAdjacentHTML('beforeend', SN.renderFooter());
  }

  function menus() {
    const userMenu = SN.qs('.usermenu');
    if (userMenu) {
      const trigger = SN.qs('.user-chip', userMenu);
      trigger.addEventListener('click', (e) => {
        e.stopPropagation();
        userMenu.classList.toggle('open');
      });
      document.addEventListener('click', (e) => {
        if (!userMenu.contains(e.target)) userMenu.classList.remove('open');
      });
    }

    const menuBtn = SN.qs('[data-action="menu"]');
    const mobile = SN.qs('.mobile-nav');
    if (menuBtn && mobile) {
      menuBtn.addEventListener('click', () => {
        mobile.hidden = !mobile.hidden;
        menuBtn.setAttribute('aria-expanded', String(!mobile.hidden));
      });
    }

    document.addEventListener('click', (e) => {
      const logout = e.target.closest('[data-action="logout"]');
      if (logout) {
        Promise.resolve(SN.auth.logout()).finally(() => {
          const u = new URL(location.href);
          u.searchParams.delete('guest');
          u.searchParams.delete('owner');
          location.href = u.toString();
        });
      }
      const login = e.target.closest('[data-open-login]');
      if (login) SN.openLogin('login');
      const register = e.target.closest('[data-open-register]');
      if (register) SN.openLogin('register');
      const call = e.target.closest('[data-open-call]');
      if (call) {
        e.preventDefault();
        SN.openCallModal(call.dataset.openCall || null);
      }
    });
  }

  function searchGuard() {
    SN.qsa('form[role="search"], .hero-search, .search-bar-lg').forEach((form) => {
      form.addEventListener('submit', (e) => {
        const input = form.querySelector('input');
        if (!input || !input.value.trim()) {
          e.preventDefault();
          input.focus();
        }
      });
    });
  }

  function reveal() {
    const main = document.querySelector('main');
    if (main) main.classList.add('page-enter');
  }

  document.addEventListener('DOMContentLoaded', () => {
    chrome();
    menus();
    searchGuard();
    reveal();
    if (typeof window.SN_PAGE === 'function') window.SN_PAGE();
    if (typeof window.SN_ADMIN_PAGE === 'function') window.SN_ADMIN_PAGE();
  });
})();
