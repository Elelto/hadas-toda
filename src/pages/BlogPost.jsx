import React from 'react';
import { useParams, Link } from 'react-router-dom';
import '../styles/blog.css';
import SEOHead from '../components/SEOHead';
import InnerPageSkeleton from '../components/InnerPageSkeleton';
import OptimizedImage from '../components/OptimizedImage';
import NotFound from './NotFound';
import { categoryLabel } from '../data/blogCategories';
import { useBlogPosts } from '../hooks/useBlogPosts';
import { articleHtml } from '../utils/articleHtml';

export default function BlogPost() {
  const { slug } = useParams();
  const { posts, checked } = useBlogPosts();
  const post = posts.find(post => post.slug === slug);

  // An article published after this build is found once the live list arrives.
  if (!post && !checked) return <InnerPageSkeleton />;
  if (!post) return <NotFound title="המאמר לא נמצא" to="/blog" label="חזרה לבלוג" />;

  // מציאת המאמרים הקודם והבא
  const currentIndex = posts.findIndex(p => p.slug === slug);
  const prevPost = currentIndex > 0 ? posts[currentIndex - 1] : null;
  const nextPost = currentIndex < posts.length - 1 ? posts[currentIndex + 1] : null;

  // המאמרים הקרובים ביותר בנושא, גם כשלמאמר עוד לא נבחרה קטגוריה
  const shared = other => other.categories.filter(category => post.categories.includes(category)).length;
  const relatedPosts = posts.filter(other => other.slug !== slug).sort((a, b) => shared(b) - shared(a)).slice(0, 3);

  return (
    <>
      <SEOHead
        title={post.title}
        description={post.excerpt || post.title}
        canonicalUrl={`/blog/${slug}`}
        ogImage={post.image}
        article={{ title: post.title, date: post.date, sections: post.categories.map(categoryLabel) }}
      />
      <div className="blog-post-page page-reveal">
        <div className="container">
          {/* כותרת המאמר */}
          <header className="blog-post-header">
            <div className="blog-post-meta">
              <time className="blog-post-date" dateTime={post.date}>{post.formattedDate || post.date}</time>
              <div className="blog-post-categories">
                {post.categories.map(category => (
                  <span key={category} className={`blog-category ${category}`}>
                    {categoryLabel(category)}
                  </span>
                ))}
              </div>
            </div>
            <h1 className="blog-post-title">{post.title}</h1>
            <p className="blog-post-excerpt">{post.excerpt}</p>
          </header>
          
          {/* תמונת כותרת */}
          <div className="blog-post-featured-image">
            <OptimizedImage src={post.image} alt={post.title} loading="eager" />
          </div>
          
          {/* תוכן המאמר */}
          <div className="blog-post-content">
            <div dangerouslySetInnerHTML={{ __html: articleHtml(post.content) }} />
          </div>
          
          {/* מידע על הכותבת */}
          <div className="blog-post-author">
            <div className="author-image">
              <img src="/images/logo.png" alt="" style={{ objectFit: 'contain' }} />
            </div>
            <div className="author-info">
              <h3><Link to="/about">הדס תודה</Link></h3>
              <p>קלינאית תקשורת (M.A), בוגרת החוג להפרעות בתקשורת באוניברסיטת תל אביב</p>
            </div>
          </div>

          <aside className="blog-post-cta">
            <h2>רוצים להתייעץ על התאמת טיפול?</h2>
            <p>
              המידע במאמר כללי ואינו מחליף הערכה אישית. אפשר לפנות אליי מהארץ ומחו״ל, ובשיחת היכרות
              נבדוק יחד אם מתאים לכם <Link to="/online-therapy">מפגש בזום</Link> או <Link to="/bnei-brak">בקליניקה בבני ברק</Link>.
              אפשר גם לקרוא על <Link to="/services">תחומי הטיפול</Link>.
            </p>
            <Link to="/contact" className="bb-btn bb-btn-primary">לפנייה ולהתייעצות</Link>
          </aside>

          {/* ניווט בין מאמרים */}
          <div className="blog-post-navigation">
            {prevPost && (
              <Link to={`/blog/${prevPost.slug}`} className="prev-post">
                <span className="nav-label">המאמר הקודם</span>
                <span className="nav-title">{prevPost.title}</span>
              </Link>
            )}
            
            <Link to="/blog" className="back-to-blog">
              חזרה לבלוג
            </Link>
            
            {nextPost && (
              <Link to={`/blog/${nextPost.slug}`} className="next-post">
                <span className="nav-label">המאמר הבא</span>
                <span className="nav-title">{nextPost.title}</span>
              </Link>
            )}
          </div>
          
          {/* מאמרים נוספים שעשויים לעניין */}
          <div className="related-posts">
            <h3 className="related-posts-title">מאמרים נוספים שעשויים לעניין אותך</h3>
            <div className="related-posts-grid">
              {relatedPosts
                .map(relatedPost => (
                  <div className="related-post-card" key={relatedPost.id}>
                    <Link to={`/blog/${relatedPost.slug}`}>
                      <div className="related-post-image">
                        <OptimizedImage src={relatedPost.image} alt={relatedPost.title} />
                      </div>
                      <h4 className="related-post-title">{relatedPost.title}</h4>
                    </Link>
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
