import { db } from '../services/firebase';
import { doc, getDoc } from 'firebase/firestore';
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
      const data = docSnap.data();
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
