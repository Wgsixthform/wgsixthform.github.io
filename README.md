# Sixth form photo wall

A temporary photo and video gallery. Anyone with the link can browse, like and upload; uploads stay private until an admin approves them on `admin.html`.

- `index.html` - the gallery, likes and the Upload pop-up
- `admin.html` - approve, hide or delete photos (admins only)
- `config.js` - site name, contact email and the Supabase project URL/publishable key
- `supabase/schema.sql` - tables, security rules and storage bucket

Hosted on GitHub Pages, backed by Supabase (database, storage, anonymous sign-in).
