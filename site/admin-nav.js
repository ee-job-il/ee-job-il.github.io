// On a device that turned on admin alerts, the menu gets a link to the alert log.
export function addAdminLink() {
  const nav = document.querySelector('header.top nav');
  if (!nav || nav.querySelector('.admin-link') || localStorage.getItem('isAdmin') !== '1') return;
  const a = document.createElement('a');
  a.href = 'admin.html'; a.className = 'admin-link'; a.textContent = '🛠️ יומן תקלות';
  if (location.pathname.endsWith('/admin.html')) a.setAttribute('aria-current', 'page');
  nav.append(a);
}
export function markAdmin() { localStorage.setItem('isAdmin', '1'); addAdminLink(); }
addAdminLink();
