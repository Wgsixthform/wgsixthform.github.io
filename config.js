// Site settings. The publishable key is public by design: what it can do is
// limited by the security rules in supabase/schema.sql.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm';

export const SITE = {
  title: 'Wolgarston Sixth Form',
  admin: 'Tobi',
  contact: 'tobi@tobihussey.com',
};

export const sb = createClient('https://lewqigmddqzmuaaujudz.supabase.co', 'sb_publishable_MH4Rb1W1RhqYQZP_9u4YEg_MW0S_w_U');
export const bucket = sb.storage.from('photos');
