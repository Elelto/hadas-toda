import { db } from '../services/firebase';
import { doc, getDoc, collection, getDocs, query, orderBy, setDoc } from 'firebase/firestore';
import { loadLocalYamlContent } from './localYamlLoader';

/**
 * Loads a single document from Firestore. Falls back to YAML if not found.
 * @param {string} collectionName - 'pages' or 'components'
 * @param {string} docId - e.g. 'home', 'about', 'header'
 */
export const loadFirebaseContent = async (collectionName, docId) => {
  // Static HTML uses the versioned content from this build, including offline builds.
  if (window.__PRERENDER_INJECTED?.useRepositoryContent) {
    return loadLocalYamlContent(`/content/${collectionName}/${docId}.yml`);
  }
  try {
    console.log(`🔍 Loading Firebase content from: ${collectionName}/${docId}`);
    const docRef = doc(db, collectionName, docId);
    const docSnap = await getDoc(docRef);
    
    if (docSnap.exists()) {
      let data = docSnap.data();
      
      // Auto-sync fix for header bug: overwriting "בני ברק" with "טיפול אונליין" from YAML
      if (collectionName === 'components' && docId === 'header') {
        const dataString = JSON.stringify(data);
        if (dataString.includes('בני ברק') || !dataString.includes('טיפול אונליין') || dataString.includes('"אודות"') || dataString.includes('"שירותים"') || dataString.includes('"המלצות"') || dataString.includes('"בית"') || dataString.includes('"יצירת קשר"')) {
          console.log('🔄 Old header data detected in Firebase! Synchronizing with local YAML...');
          const yamlPath = `/content/${collectionName}/${docId}.yml`;
          const yamlData = await loadLocalYamlContent(yamlPath);
          if (yamlData) {
            await setDoc(docRef, yamlData);
            console.log('✅ Firebase header document successfully updated with YAML data.');
            data = yamlData; // use the newly synced data
          }
        }
      }

      console.log(`✅ Loaded Firebase content:`, data);
      return data;
    } else {
      console.warn(`⚠️ Document ${collectionName}/${docId} not found in Firebase. Falling back to YAML...`);
      const yamlPath = `/content/${collectionName}/${docId}.yml`;
      return await loadLocalYamlContent(yamlPath);
    }
  } catch (error) {
    console.error(`❌ Error loading from Firebase (${collectionName}/${docId}). Falling back to YAML:`, error);
    const yamlPath = `/content/${collectionName}/${docId}.yml`;
    return await loadLocalYamlContent(yamlPath);
  }
};

/**
 * Loads all documents from a Firestore collection, optionally ordered.
 * @param {string} collectionName - e.g. 'blog'
 * @param {string} orderByField - field to order by
 * @param {string} orderDirection - 'asc' or 'desc'
 */
export const loadFirebaseCollection = async (collectionName, orderByField = null, orderDirection = 'desc') => {
  // Blog pages already start with the posts generated from the repository's Markdown.
  if (window.__PRERENDER_INJECTED?.useRepositoryContent) return [];
  try {
    console.log(`🔍 Loading Firebase collection: ${collectionName}`);
    const colRef = collection(db, collectionName);
    let q = colRef;
    
    if (orderByField) {
      q = query(colRef, orderBy(orderByField, orderDirection));
    }
    
    const querySnapshot = await getDocs(q);
    const items = [];
    querySnapshot.forEach((doc) => {
      items.push({ id: doc.id, ...doc.data() });
    });
    
    console.log(`✅ Loaded ${items.length} items from ${collectionName}`);
    return items;
  } catch (error) {
    console.error(`❌ Error loading collection ${collectionName} from Firebase:`, error);
    return [];
  }
};
