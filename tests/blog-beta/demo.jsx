import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BookOpen, Feather, RotateCcw, NotebookPen } from 'lucide-react';
import BlogManager from '../../src/components/admin/BlogManager.jsx';
import { readers } from './transport.mjs';
import './demo.css';

const user = { getIdToken: async () => 'practice' };
function Demo() {
  const [release, setRelease] = useState(readers);
  useEffect(() => {
    const refresh = () => setRelease(readers());
    window.addEventListener('demo-publication', refresh);
    return () => window.removeEventListener('demo-publication', refresh);
  }, []);
  function reset() {
    if (confirm('למחוק את השינויים בתרגול ולהתחיל מחדש?')) location.reload();
  }
  return <>
    <header>
      <div className="brand"><Feather aria-hidden="true"/>הדס תודה<span>סביבת תרגול</span></div>
      <button onClick={reset}><RotateCcw size={16} aria-hidden="true"/>איפוס</button>
    </header>
    <section className="intro">
      <h1>איך מפרסמים מאמר?</h1>
      <p>בחרי ״עריכה״ בסיפור לדוגמה, שַני את הטקסט ונסי את התצוגה המקדימה. אחרי לחיצה על ״פרסום באתר״ תוכלי לראות כאן מה יקראו המבקרים.</p>
    </section>
    <div className="banner">הפרסום הוא להדגמה בלבד. השינויים נשארים בלשונית ונמחקים ברענון. השתמשי בתוכן דמה בלבד.</div>
    <main>
      <BlogManager user={user} />
      <aside aria-live="polite">
        <h2><BookOpen aria-hidden="true"/>מה רואים הקוראים?</h2>
        {release.posts.length === 0 && <div className="empty">
          <NotebookPen size={44} strokeWidth={1.3} aria-hidden="true" />
          <strong>עדיין לא פורסם מאמר</strong>
          <p>טיוטות נשארות במסך הניהול. רק מאמרים שבחרת לפרסם יופיעו כאן.</p>
        </div>}
        {release.posts.map(post => <article key={post.id}>
          <small>{post.formattedDate}</small>
          <h3>{post.title}</h3>
          <p>{post.excerpt}</p>
          {post.image && <img src={post.image} alt="" />}
          <div dangerouslySetInnerHTML={{ __html: post.content }} />
        </article>)}
      </aside>
    </main>
  </>;
}

// Pasted links are text for the purposes of the demo.
for (const event of ['click', 'auxclick']) {
  document.addEventListener(event, e => { if (e.target.closest('a')) e.preventDefault(); });
}
createRoot(document.getElementById('root')).render(<Demo />);
