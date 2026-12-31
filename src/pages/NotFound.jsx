import React from 'react';
import { Link } from 'react-router-dom';
import SEOHead from '../components/SEOHead';

export default function NotFound({ title = 'העמוד לא נמצא', to = '/', label = 'חזרה לדף הבית' }) {
  return (
    <div className="container section-padding" style={{ textAlign: 'center', minHeight: '50vh', paddingTop: '100px' }}>
      <SEOHead noindex title={title} description={title} />
      <h1>{title}</h1>
      <p>ייתכן שהקישור השתנה או שהעמוד הוסר.</p>
      <Link to={to} className="bb-btn bb-btn-primary">{label}</Link>
    </div>
  );
}
