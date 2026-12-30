import { privateCover } from './cover';
import { blogCategories } from '../../data/blogCategories';
import React, { useEffect, useState } from 'react';
import './blog-manager.css';

const messages = {
  conflict: 'הכתובת תפוסה או שהמאמר השתנה מאז הפתיחה. העתיקי את השינויים ופתחי מחדש את הרשימה.',
  unauthorized: 'יש להתחבר שוב כדי לנהל את הבלוג.',
  forbidden: 'לחשבון הזה אין הרשאת ניהול בלוג.',
  'invalid-cover': 'התמונה לא תקינה. בחרי תמונה אחרת.',
  'invalid-slug': 'הכתובת צריכה לכלול אותיות קטנות באנגלית, מספרים ומקפים בין מילים.',
  'invalid-article': 'בדקי את הכותרת, התאריך, התמונה, הקטגוריות ואורך התוכן.',
  'empty-article': 'הוסיפי תוכן למאמר לפני הפרסום.'
};

export async function blogRequest(user, command) {
  const token = await user.getIdToken();
  const response = await fetch('/.netlify/functions/blog', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(command)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function state(entry) {
  if (entry.hidden === 'deleted') return 'בסל המחזור';
  if (entry.hidden) return 'בארכיון';
  if (!entry.published) return 'טיוטה';
  if (entry.published !== entry.latest) return 'טיוטה חדשה · גרסה קודמת נבחרה לפרסום';
  return 'נבחר לפרסום';
}

function emptyPost() {
  return {
    slug: '', title: '', excerpt: '', image: '', content: '', categories: [],
    date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jerusalem' })
  };
}

export default function BlogManager({ user, leaveGuard }) {
  const [data, setData] = useState(null);
  const [live, setLive] = useState(null);
  const [editor, setEditor] = useState(null);
  const [preview, setPreview] = useState(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const dirty = !!editor?.dirty;
  const canLeave = () => !busy && (!dirty || window.confirm('יש שינויים שלא נשמרו. לצאת ולוותר עליהם?'));

  useEffect(() => {
    if (!leaveGuard) return;
    leaveGuard.current = canLeave;
    return () => { leaveGuard.current = null; };
  }, [leaveGuard, dirty, busy]);

  useEffect(() => {
    if (!dirty) return;
    function warn(event) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function selectCover(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setNotice('');
    try {
      update({ image: await privateCover(file) });
    } catch (error) {
      setNotice(error.name === 'Error' ? error.message : 'לא ניתן לקרוא את התמונה.');
    } finally {
      setBusy(false);
    }
  }

  async function run(command, done) {
    setBusy(true);
    setNotice('');
    try {
      const result = await blogRequest(user, command);
      if (result.data) setData(result.data);
      done?.(result);
    } catch (error) {
      // A timeout may be after the commit. Keep the form intact and check before retrying.
      setNotice(messages[error.message] || 'אין אישור מהשרת. בדקי את הרשימה לפני ניסיון נוסף.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { run({ action: 'list' }); }, [user]);

  useEffect(() => {
    if (!data) return;
    let active = true;
    async function refresh() {
      try {
        const response = await fetch('/blog-release.json', { cache: 'no-store' });
        const release = await response.json();
        if (active) setLive(release.source === 'firestore' ? release.revision : null);
      } catch {
        if (active) setLive(null);
      }
    }
    refresh();
    const timer = setInterval(refresh, 20000);
    return () => { active = false; clearInterval(timer); };
  }, [data]);

  function open(entry, version) {
    if (!canLeave()) return;
    setPreview(null);
    if (!entry) {
      setEditor({ post: emptyPost(), tags: '', entry: null });
      return;
    }
    run({ action: 'version', slug: entry.slug, version }, ({ post }) => {
      setEditor({ post, entry, version, tags: post.categories.join(', ') });
    });
  }

  function update(fields) {
    setPreview(null);
    setEditor(current => ({ ...current, dirty: true, post: { ...current.post, ...fields } }));
  }

  function finish({ queued }) {
    setEditor(null);
    setPreview(null);
    if (queued === false) setNotice('השינוי נשמר, אך לא התקבל אישור לתחילת הבנייה. אפשר לנסות שוב.');
    else if (queued) setNotice('בקשת הבנייה התקבלה. בדקי למטה אם הגרסה כבר באתר.');
    else setNotice('השינוי נשמר בניהול בלבד.');
  }

  function submit(action) {
    const post = { ...editor.post, categories: editor.tags.split(',').map(s => s.trim()).filter(Boolean) };
    run({ action, slug: post.slug, expected: editor.entry?.change ?? 0, post },
      action === 'preview' ? result => setPreview(result.post) : finish);
  }

  function hide(entry, action) {
    const verb = action === 'delete' ? 'להעביר לסל המחזור' : 'להעביר לארכיון';
    if (action !== 'restore' && !window.confirm(verb + ' את ״' + entry.title + '״? המאמר יוסר מהאתר לאחר בנייה מוצלחת.')) return;
    run({ action, slug: entry.slug, expected: entry.change }, finish);
  }

  const post = editor?.post;
  return (
    <div className="panel-card blog-manager" dir="rtl">
      <h2>ניהול הבלוג</h2>
      <p role="status">{busy ? 'ממתינה לשרת…' : notice}</p>
      <fieldset disabled={busy}>
        {!post && <>
          <div className="blog-actions">
            <button className="btn-add" onClick={() => run({ action: 'list' })}>רענון הרשימה</button>
            {data && <button className="btn-add" onClick={() => open()}>מאמר חדש</button>}
          </div>
          {data && <>
            <section aria-live="polite">
              <strong>גרסה מבוקשת {data.revision} · {live === null ? 'מצב האתר לא ידוע' : 'גרסה באתר ' + live}</strong>
              {live === data.revision ? <p>הגרסה המבוקשת עלתה לאתר.</p> :
                live > data.revision ? <p>יש גרסה חדשה יותר. רענני את הרשימה.</p> : <>
                  <p>עד לסיום הבנייה תוצג הגרסה הקודמת. אם העדכון מתעכב, אפשר לבקש בנייה חוזרת.</p>
                  <button className="btn-cancel" onClick={() => run({ action: 'retry' }, finish)}>ניסיון פרסום חוזר</button>
                </>}
            </section>
            {data.entries.length === 0 && <p>עדיין אין מאמרים.</p>}
            <div className="admin-list">
              {data.entries.map(entry => (
                <div key={entry.slug} className="admin-item-row">
                  <div className="item-info">
                    <strong>{entry.title}</strong>
                    <span>{state(entry)} · <bdi>{entry.slug}</bdi></span>
                  </div>
                  <div className="blog-actions">
                    {entry.hidden ? (
                      <button className="btn-cancel" onClick={() => hide(entry, 'restore')}>שחזור כטיוטה</button>
                    ) : <>
                      <button className="btn-add" onClick={() => open(entry, entry.latest)}>עריכה</button>
                      <button className="btn-cancel" onClick={() => hide(entry, 'archive')}>ארכיון</button>
                      <button className="btn-cancel" onClick={() => hide(entry, 'delete')}>מחיקה</button>
                    </>}
                  </div>
                </div>
              ))}
            </div>
          </>}
        </>}
        {post && <form className="admin-form" onSubmit={event => { event.preventDefault(); submit('draft'); }}>
          {editor.entry && <label>פתיחת גרסה קודמת לעריכה (תחליף שינויים שלא נשמרו)
            <select value={editor.version} onChange={e => open(editor.entry, Number(e.target.value))}>
              {Array.from({ length: editor.entry.latest }, (_, i) => editor.entry.latest - i).map(v =>
                <option key={v} value={v}>גרסה {v}{v === editor.entry.published ? ' · נבחרה לפרסום' : ''}</option>)}
            </select>
          </label>}
          <label>כותרת
            <input required maxLength={250} className="login-input" value={post.title} onChange={e => update({ title: e.target.value })} />
          </label>
          <label>כתובת קבועה באנגלית, לדוגמה <bdi>speech-tips</bdi>
            <input required dir="ltr" readOnly={!!editor.entry} className="login-input" value={post.slug} onChange={e => update({ slug: e.target.value })} />
          </label>
          <label>תאריך
            <input type="date" required className="login-input" value={post.date} onChange={e => update({ date: e.target.value })} />
          </label>
          <label>תקציר
            <textarea className="admin-textarea" maxLength={1500} value={post.excerpt} onChange={e => update({ excerpt: e.target.value })} />
          </label>
          <label>קטגוריות מופרדות בפסיקים <bdi>({blogCategories.map(item => item.id).join(', ')})</bdi>
            <input className="login-input" value={editor.tags} onChange={e => { setPreview(null); setEditor({ ...editor, dirty: true, tags: e.target.value }); }} />
          </label>
          <label>תמונת נושא
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={selectCover} />
          </label>
          {post.image && <div><img src={post.image} alt="תמונת נושא" />
            <button type="button" className="btn-cancel" onClick={() => update({ image: '' })}>הסרת התמונה</button>
          </div>}
          <label>תוכן המאמר (טקסט, Markdown או HTML. לאחר שמירה יוצג כ־HTML)
            <textarea className="admin-textarea" rows={14} value={post.content} onChange={e => update({ content: e.target.value })} />
          </label>
          <div className="blog-actions">
            <button type="submit" className="btn-cancel">שמירת טיוטה</button>
            <button type="button" className="btn-cancel" onClick={() => submit('preview')}>תצוגה מקדימה</button>
            <button type="button" className="btn-save" onClick={() => submit('publish')}>פרסום באתר</button>
            <button type="button" className="btn-cancel" onClick={() => { if (canLeave()) { setEditor(null); setPreview(null); } }}>חזרה לרשימה</button>
          </div>
          {preview && <article aria-label="תצוגה מקדימה">
            <h3>{preview.title}</h3><p>{preview.excerpt}</p>
            {preview.image && <img src={preview.image} alt="" />}
            <div dangerouslySetInnerHTML={{ __html: preview.content }} />
          </article>}
        </form>}
      </fieldset>
    </div>
  );
}
