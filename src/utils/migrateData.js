import { db } from '../services/firebase';
import { doc, setDoc } from 'firebase/firestore';
import { loadYamlContent } from './yamlLoader';

export const migrateDataToFirebase = async (onProgress) => {
  const logs = [];
  const log = (msg) => {
    console.log(msg);
    logs.push(msg);
    if (onProgress) onProgress([...logs]);
  };

  log('🚀 מתחיל מיגרציה של נתוני האתר ל-Firebase...');

  // 1. מיגרציה של דפי האתר
  const pages = ['home', 'about', 'services', 'contact', 'testimonials'];
  for (const page of pages) {
    try {
      log(`🔄 טוען נתונים עבור דף: ${page}...`);
      const data = await loadYamlContent(`/content/pages/${page}.yml`);
      if (data) {
        await setDoc(doc(db, 'pages', page), data);
        log(`✅ דף ${page} הועבר בהצלחה ל-Firebase!`);
      } else {
        log(`⚠️ לא נמצאו נתונים עבור דף: ${page}`);
      }
    } catch (error) {
      log(`❌ שגיאה בהעברת דף ${page}: ${error.message}`);
    }
  }

  // 2. מיגרציה של רכיבי ממשק (Header & Footer)
  const components = ['header', 'footer'];
  for (const comp of components) {
    try {
      log(`🔄 טוען נתונים עבור רכיב: ${comp}...`);
      const data = await loadYamlContent(`/content/components/${comp}.yml`);
      if (data) {
        await setDoc(doc(db, 'components', comp), data);
        log(`✅ רכיב ${comp} הועבר בהצלחה ל-Firebase!`);
      } else {
        log(`⚠️ לא נמצאו נתונים עבור רכיב: ${comp}`);
      }
    } catch (error) {
      log(`❌ שגיאה בהעברת רכיב ${comp}: ${error.message}`);
    }
  }

  // Never seed blog content from the browser. See docs/blog-publishing.md.
  log('🎉 תהליך המיגרציה הסתיים בהצלחה!');
};
