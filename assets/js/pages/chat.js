(function () {
  const p = new URLSearchParams(location.search);
  const user = p.get('user');
  location.replace('mailbox.html?section=dm' + (user ? '&user=' + encodeURIComponent(user) : ''));
})();
