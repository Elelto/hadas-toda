import React, { useEffect, useState } from 'react';
import { FaExclamationTriangle, FaGlobe } from 'react-icons/fa';

const KEY = 'publishing';
const GIVE_UP_MS = 10 * 60 * 1000;
const READY = 'כל שמירה מופיעה מיד לגולשים. כשסיימתם את כל השינויים, לחצו פעם אחת כדי שגם גוגל יקבל אותם.';
const WARNING = 'חשוב לפרסם כמה שפחות: רק פעם אחת, כשסיימתם הכול. כל פרסום צורך מהמכסה החודשית, וכשהיא נגמרת האתר כולו מושהה.';
const ERRORS = {
  401: 'צריך להתחבר מחדש כדי לפרסם.',
  503: 'הפרסום עוד לא הופעל ב-Netlify.'
};
const FAILED = 'הפרסום לא הצליח. השינויים שמורים, נסו שוב בעוד כמה דקות.';

// A reload during the build must not offer a second one.
function readPending() {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

const PublishBar = ({ user }) => {
  const [pending, setPending] = useState(readPending);
  const [sending, setSending] = useState(false);
  const [text, setText] = useState(READY);
  const busy = sending || Boolean(pending);

  useEffect(() => {
    if (!pending) return;
    const finish = result => {
      localStorage.removeItem(KEY);
      setPending(null);
      setText(result);
    };
    const check = async () => {
      try {
        const { version } = await (await fetch(`/content-version.json?t=${Date.now()}`)).json();
        if (version && version !== pending.before) return finish('פורסם! גם גוגל יקבל את הגרסה החדשה בביקור הבא שלו.');
      } catch { /* The next check tries again. */ }
      if (Date.now() - pending.at > GIVE_UP_MS) finish('הפרסום לא הסתיים. השינויים שמורים והאתר ממשיך לעבוד. נסו שוב, ואם זה חוזר פנו למי שמתחזק את האתר.');
    };
    const timer = setInterval(check, window.publishPollMs ?? 15000);
    return () => clearInterval(timer);
  }, [pending]);

  const publish = async () => {
    if (busy || !window.confirm(`שמרתם את כל השינויים? רק מה שנשמר יתפרסם.\n\n${WARNING}`)) return;
    setSending(true);
    try {
      const response = await fetch('/.netlify/functions/publish', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + await user.getIdToken() }
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) setText(ERRORS[response.status] ?? FAILED);
      else if (result.state === 'building') {
        const next = { before: result.before, at: Date.now() };
        localStorage.setItem(KEY, JSON.stringify(next));
        setPending(next);
      } else setText('הכול כבר מפורסם, אין שינויים חדשים.');
    } catch {
      setText(FAILED);
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="publish-bar" aria-label="פרסום השינויים">
      <p role="status">{pending ? 'מתפרסם עכשיו, זה לוקח כמה דקות. אפשר לסגור את העמוד.' : text}</p>
      <button type="button" className="btn-save" onClick={publish} disabled={busy}>
        <FaGlobe className="btn-icon" style={{ marginLeft: '6px' }} />
        {busy ? 'מתפרסם...' : 'סיימתי, לפרסם'}
      </button>
      <p className="publish-warning">
        <FaExclamationTriangle aria-hidden="true" /> {WARNING}
      </p>
    </section>
  );
};

export default PublishBar;
