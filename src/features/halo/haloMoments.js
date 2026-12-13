/**
 * Halo's seasons and moments: what it wears today, from the visitor's own date.
 *
 *   ramadan  → holds a glowing lantern        (Hijri month 9)
 *   eid      → gold party hat                 (1–3 Shawwal, 10–13 Dhu al-Hijjah)
 *   newyear  → party hat                      (30 Dec – 2 Jan)
 *   winter   → a red scarf                    (Dec – Feb)
 *   spring   → a flower in its fur            (Mar – May)
 *   summer   → sunglasses pushed up its head  (Jun – Aug)
 *   autumn   → a leaf stuck in its fur        (Sep – Nov)
 *
 * The Islamic dates come from the browser's own Umm al-Qura calendar, so they stay right
 * every year with no table to update.
 *
 * Preview any of them with ?halo=<key> in the URL (it sticks for the visit), e.g.
 * nehalalaa.com/?halo=ramadan. ?halo=none turns accessories off.
 */

export const MOMENTS = {
  ramadan: { line: 'Ramadan Kareem! I brought a lantern.' },
  eid: { line: 'Eid Mubarak! I dressed up.' },
  newyear: { line: 'Happy New Year! Party hat: on.' },
  winter: { line: 'Brr. Like my scarf?' },
  spring: { line: 'Spring! I found a flower.' },
  summer: { line: 'Summer mode: on.' },
  autumn: { line: 'A leaf got stuck in my fur. I’m keeping it.' },
};

function hijri(date) {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric', day: 'numeric' }).formatToParts(date);
    const get = (t) => Number(parts.find((p) => p.type === t)?.value);
    return { month: get('month'), day: get('day') };
  } catch {
    return null;
  }
}

function forced() {
  try {
    const q = new URLSearchParams(location.search).get('halo');
    if (q) sessionStorage.setItem('halo-moment', q);
    return sessionStorage.getItem('halo-moment');
  } catch {
    return null;
  }
}

/** Today's moment key (or null), e.g. 'winter'. */
export function currentMoment(date = new Date()) {
  const f = forced();
  if (f) return f === 'none' || !MOMENTS[f] ? null : f;

  const h = hijri(date);
  if (h) {
    if (h.month === 9) return 'ramadan';
    if ((h.month === 10 && h.day <= 3) || (h.month === 12 && h.day >= 10 && h.day <= 13)) return 'eid';
  }
  const m = date.getMonth(); // 0 = January
  const d = date.getDate();
  if ((m === 11 && d >= 30) || (m === 0 && d <= 2)) return 'newyear';
  if (m === 11 || m <= 1) return 'winter';
  if (m <= 4) return 'spring';
  if (m <= 7) return 'summer';
  return 'autumn';
}
