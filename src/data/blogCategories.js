export const blogCategories = [
  ['voice', 'קול'], ['speech', 'דיבור'], ['language', 'שפה'],
  ['children', 'ילדים'], ['adults', 'מבוגרים'], ['tips', 'טיפים'],
  ['development', 'התפתחות'], ['research', 'מחקר']
].map(([id, label]) => ({ id, label }));

export const categoryLabel = id => blogCategories.find(item => item.id === id)?.label ?? id;
