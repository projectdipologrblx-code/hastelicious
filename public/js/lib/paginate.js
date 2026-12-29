/** Cursor pagination with de-duplication by id. fetchPage({cursor,limit}) → {items,nextCursor}. */
export function createPager(fetchPage, limit) {
  let cursor = null;
  const p = { items: [], done: false, loading: false, error: '' };
  p.add = (list, front = false) => { const seen = new Set(p.items.map((i) => i.id)); const fresh = list.filter((i) => !seen.has(i.id) && seen.add(i.id)); p.items[front ? 'unshift' : 'push'](...fresh); return fresh; };
  p.remove = (id) => { p.items = p.items.filter((i) => i.id !== id); };
  p.replace = (x) => { p.items = p.items.map((i) => (i.id === x.id ? x : i)); };
  p.more = async () => {
    if (p.loading || p.done) return [];
    p.loading = true; p.error = '';
    try { const r = await fetchPage({ cursor, limit }); cursor = r.nextCursor; p.done = !cursor; return p.add(r.items); }
    catch (e) { p.error = e.message || 'Couldn’t load.'; return []; }
    finally { p.loading = false; }
  };
  return p;
}
