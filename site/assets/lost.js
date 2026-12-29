// Someone who was made an admin opens their link here for the first time. If it is good, this browser may see the page from now on (server/README.md).
if (location.hash.startsWith('#welcome=')) fetch('/api/admin/knock', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({code: location.hash.slice(9)})})
  .then(r => r.ok ? location.reload() : document.getElementById('why').textContent = 'This link was used already or is too old. Ask for a new one.', () => {});
