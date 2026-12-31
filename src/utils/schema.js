// Structured data for one page: who Hadas is, what the page is, and how they connect.
// State only facts that also appear on the site. Every page describes the same
// business and the same person, so search engines see one entity.
export const SITE = 'https://hadas-toda.co.il';
const ref = id => ({ '@id': SITE + '/#' + id });

const business = {
  '@type': ['MedicalBusiness', 'MedicalOrganization'],
  ...ref('organization'),
  name: 'הדס תודה - קלינאית תקשורת',
  alternateName: 'Hadas Toda, Speech-Language Pathologist',
  description: 'קלינאית תקשורת (M.A) לילדים ולמבוגרים: גמגום, קול וצרידות, היגוי, תפקודי פה ומובנות דיבור. מפגשים בזום ובקליניקה בבני ברק.',
  url: SITE + '/',
  logo: SITE + '/images/logo.png',
  image: SITE + '/images/logo.png',
  telephone: '+972-50-679-6209',
  email: 'hadas.toda.info@gmail.com',
  address: { '@type': 'PostalAddress', streetAddress: "שיכון ג'", addressLocality: 'בני ברק', addressCountry: 'IL' },
  areaServed: { '@type': 'Country', name: 'ישראל' },
  medicalSpecialty: 'SpeechPathology',
  founder: ref('person'),
  sameAs: ['https://www.facebook.com/profile.php?id=61566802899787', 'https://www.instagram.com/hadas_toda/']
};

const person = {
  '@type': 'Person',
  ...ref('person'),
  name: 'הדס תודה',
  alternateName: 'Hadas Toda',
  jobTitle: 'קלינאית תקשורת',
  url: SITE + '/about/',
  worksFor: ref('organization'),
  hasCredential: { '@type': 'EducationalOccupationalCredential', credentialCategory: 'degree', name: 'תואר שני (M.A) בהפרעות בתקשורת' },
  alumniOf: { '@type': 'CollegeOrUniversity', name: 'אוניברסיטת תל אביב' },
  knowsLanguage: 'he',
  knowsAbout: ['גמגום והפרעות שטף', 'קול וצרידות', 'היגוי', 'תפקודי פה ודחיקת לשון', 'מובנות דיבור', 'התפתחות שפה']
};

const website = {
  '@type': 'WebSite', ...ref('website'), name: 'הדס תודה - קלינאית תקשורת', url: SITE + '/', inLanguage: 'he', publisher: ref('organization')
};

export function pageSchema({ url, title, description, article, name = article?.title ?? title, type = 'WebPage', faqs, services }) {
  const crumbs = [['ראשי', SITE + '/'], ...(article ? [['בלוג', SITE + '/blog/']] : []), [name, url]];
  const page = {
    '@type': type, '@id': url, url, name: title, description, inLanguage: 'he',
    isPartOf: ref('website'), about: ref(type === 'AboutPage' ? 'person' : 'organization')
  };
  const graph = [business, person, website, page];

  if (url !== SITE + '/') {
    page.breadcrumb = { '@id': url + '#breadcrumb' };
    graph.push({
      '@type': 'BreadcrumbList', '@id': url + '#breadcrumb',
      itemListElement: crumbs.map(([label, item], index) => ({ '@type': 'ListItem', position: index + 1, name: label, item }))
    });
  }
  if (article) {
    graph.push({
      '@type': 'BlogPosting', '@id': url + '#article', url, headline: article.title, description, image: article.image,
      datePublished: article.date, author: ref('person'), publisher: ref('organization'), mainEntityOfPage: { '@id': url },
      ...(article.sections?.length && { articleSection: article.sections }), inLanguage: 'he'
    });
  }
  for (const [index, service] of (services ?? []).entries()) {
    graph.push({ '@type': 'Service', '@id': `${url}#service-${index + 1}`, provider: ref('organization'), areaServed: business.areaServed, ...service });
  }
  // Only questions that visitors see on the same page.
  if (faqs?.length) {
    graph.push({
      '@type': 'FAQPage', '@id': url + '#faq', isPartOf: { '@id': url },
      mainEntity: faqs.map(({ question, answer }) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } }))
    });
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}
