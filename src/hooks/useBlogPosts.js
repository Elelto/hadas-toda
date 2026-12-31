import { useEffect, useState } from 'react';
import builtPosts from '../data/blogPosts';
import { loadFirebaseCollection } from '../utils/firebaseLoader';

// Starts from the articles in this build, then picks up edits made since.
export function useBlogPosts() {
  const [posts, setPosts] = useState(builtPosts);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let current = true;
    loadFirebaseCollection('blog', 'date', 'desc').then(live => {
      if (!current) return;
      if (live.length) setPosts(live.map(post => ({ ...post, categories: post.categories ?? [] })));
      setChecked(true);
    });
    return () => { current = false; };
  }, []);

  return { posts, checked };
}
