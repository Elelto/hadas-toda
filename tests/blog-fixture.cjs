const empty = { schema: 1, revision: 1, count: 0, entries: [] };
const post = {
  slug: 'test-post', title: 'מאמר בדיקה', date: '2026-01-02', categories: ['speech'],
  content: '<p>זהו טקסט מקומי לבדיקת פרסום המאמר בלבד. אפשר לקרוא את כל המאמר ללא חיבור למסד הנתונים.</p>'
};

// Exercise the real transaction callback and document paths without any SDK credentials.
function memoryStore(initial = empty) {
  const rows = new Map([['blogPublishing/current', structuredClone(initial)]]);
  const ref = path => ({
    path, collection: key => ref(path + '/' + key), doc: key => ref(path + '/' + key),
    get: async () => ({ exists: rows.has(path), data: () => structuredClone(rows.get(path)) })
  });
  return {
    rows, doc: ref, collection: ref,
    getAll: (...refs) => Promise.all(refs.map(r => r.get())),
    async runTransaction(callback) {
      const pending = new Map(rows);
      const result = await callback({
        get: r => r.get(),
        create(r, data) {
          if (pending.has(r.path)) throw new Error('duplicate');
          pending.set(r.path, structuredClone(data));
        },
        set: (r, data) => pending.set(r.path, structuredClone(data))
      });
      pending.forEach((value, key) => rows.set(key, value));
      return result;
    }
  };
}
module.exports = { empty, memoryStore, post };
