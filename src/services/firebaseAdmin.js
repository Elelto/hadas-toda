// Sign-in, saving and uploads: loaded only by the editor.
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { app } from './firebase';

export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);
