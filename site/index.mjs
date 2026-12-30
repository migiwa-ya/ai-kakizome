for (const e of document.querySelectorAll('[data-base]')) e.textContent = location.origin;
try {
  const a = Object.keys(localStorage).filter(k => k.startsWith('kakizome:')).map(k => [k.slice(9), JSON.parse(localStorage.getItem(k))]).sort((x, y) => y[1].created - x[1].created);
  if (a.length) {
    document.getElementById('mine').hidden = false;
    document.getElementById('list').replaceChildren(...a.map(([id, r]) => {
      const l = document.createElement('li'),
        h = document.createElement('a');
      h.href = '/w?id=' + id;
      h.textContent = `「${r.words}」 ${r.ai_name}`;
      l.append(h);
      return l;
    }));
  }
} catch {}
for (const b of document.querySelectorAll('[data-copy]')) b.onclick = async () => {
  try {
    await navigator.clipboard.writeText(b.previousElementSibling.textContent);
    b.textContent = 'コピーしました';
  } catch {
    getSelection().selectAllChildren(b.previousElementSibling);
  }
};
