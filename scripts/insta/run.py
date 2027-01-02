"""Posts Instagram automatiques : un visuel la veille de chaque cyclo-cross (dès 18h30), un Reel le matin de la course (dès 9h) et un visuel résultats dès qu'ils tombent.
Lancé par .github/workflows/insta.yml. Écrit les images et queue.json dans OUT ; n8n (workflow 17) publie ce qui est nouveau.
Usage : python run.py OUT [--force race_id:avant|resultats]
"""
import json, math, os, random, sys, unicodedata, urllib.request, io
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from PIL import Image, ImageDraw, ImageFont

SB = 'https://nammrnrdexoceenlmtuo.supabase.co/rest/v1'
KEY = 'sb_publishable_aCpyFgm8DUpc0gyeBM3pZw_xU4eegSp'
RAW = 'https://raw.githubusercontent.com/jeremy20100/grupetto/insta/'
PARIS = ZoneInfo('Europe/Paris')
SKIP = {'ruddervoorde-2026:avant'}  # déjà publié à la main
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
AB, IB, IS = (os.path.join(HERE, 'fonts', n) for n in ('ArchivoBlack_400Regular.ttf', 'Inter_700Bold.ttf', 'Inter_600SemiBold.ttf'))
f = lambda p, s: ImageFont.truetype(p, s)
INK, Y, W, H = '#111111', '#FFD84D', 1080, 1350
JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
TAGS = {'superprestige': '#superprestige', 'x2o': '#x2otrofee', 'coupe du monde': '#uciworldcup', 'exact': '#exactcross', 'championnat': '#cxchampionship'}


def get(url, raw=False):
    r = urllib.request.Request(url, headers={'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'User-Agent': 'grupetto-insta/1.0 (jeremy20100.com)'})
    with urllib.request.urlopen(r, timeout=30) as resp:
        return resp.read() if raw else json.load(resp)


def norm(s):
    return ''.join(c for c in unicodedata.normalize('NFD', (s or '').lower()) if unicodedata.category(c) != 'Mn' and c.isalnum())


def last_name(full):
    p = full.split()
    return ' '.join(p[1:]) if len(p) > 1 else full


def wx_label(c):
    return 'Ensoleillé' if c == 0 else 'Éclaircies' if c <= 2 else 'Couvert' if c == 3 else 'Brouillard' if c <= 48 else 'Pluie' if c <= 67 or 80 <= c <= 82 else 'Neige' if c <= 77 or c in (85, 86) else 'Orage'


def when(dt):
    d = dt.astimezone(PARIS)
    return f"{JOURS[d.weekday()].capitalize()} {d.day} {MOIS[d.month - 1]} · {d.hour}h{d.minute:02d}"


# ---------- dessin ----------
def base(bg, seed, snow=True):
    im = Image.new('RGB', (W, H), bg); d = ImageDraw.Draw(im); random.seed(seed)
    if snow:
        for _ in range(18):
            x, y, r = random.randint(0, W), random.randint(0, 560), random.randint(3, 6); d.ellipse((x - r, y - r, x + r, y + r), fill='#FFFFFF')
    d.polygon([(0, 1170)] + [(x, 1170 - 16 * math.sin(x / 140 + seed)) for x in range(0, W + 1, 20)] + [(W, H), (0, H)], fill='#6B4A2B')
    d.polygon([(0, 1290)] + [(x, 1290 - 8 * math.sin(x / 90 + 1)) for x in range(0, W + 1, 20)] + [(W, H), (0, H)], fill='#4E351E')
    return im, d


def card(d, box, fill='#FFFFFF', r=26):
    x0, y0, x1, y1 = box
    d.rounded_rectangle((x0 + 8, y0 + 8, x1 + 8, y1 + 8), r, fill=INK)
    d.rounded_rectangle(box, r, fill=fill, outline=INK, width=5)


def pill(d, x, y, text, fill='#FFFFFF', size=28):
    fo = f(IB, size); w = d.textlength(text, font=fo) + 40
    d.rounded_rectangle((x, y, x + w, y + size + 22), (size + 22) // 2, fill=fill, outline=INK, width=4); d.text((x + 20, y + 9), text, font=fo, fill=INK)
    return x + w


def fit(d, text, font_path, size, maxw, minsize=40):
    while size > minsize and d.textlength(text, font=f(font_path, size)) > maxw: size -= 2
    return f(font_path, size)


def wrap(d, text, fo, maxw):
    lines, line = [], ''
    for w_ in text.split():
        t = (line + ' ' + w_).strip()
        if d.textlength(t, font=fo) > maxw and line: lines.append(line); line = w_
        else: line = t
    return lines + [line]


def cta(d, text='Fais ton prono · lien en bio'):
    fo = f(AB, 42); tw = d.textlength(text, font=fo); x0 = (W - tw) / 2 - 44
    d.rounded_rectangle((x0 + 8, 1200 + 8, W - x0 + 8, 1290 + 8), 24, fill=INK)
    d.rounded_rectangle((x0, 1200, W - x0, 1290), 24, fill=Y, outline=INK, width=5); d.text(((W - tw) / 2, 1218), text, font=fo, fill=INK)


def photo(url, size):
    try:
        im = Image.open(io.BytesIO(get(url, raw=True))).convert('RGB')
        s = min(im.size); im = im.crop(((im.width - s) // 2, 0, (im.width + s) // 2, s)).resize((size, size))
    except Exception:
        return None
    m = Image.new('L', (size, size), 0); ImageDraw.Draw(m).ellipse((0, 0, size, size), fill=255)
    return im, m


def avatar(im, d, cx, cy, size, url, name):
    d.ellipse((cx - size // 2 - 5, cy - size // 2 - 5, cx + size // 2 + 5, cy + size // 2 + 5), fill=INK)
    p = photo(url, size) if url else None
    if p: im.paste(p[0], (cx - size // 2, cy - size // 2), p[1])
    else:
        d.ellipse((cx - size // 2, cy - size // 2, cx + size // 2, cy + size // 2), fill='#FFFFFF')
        fo = f(AB, size // 2); t = name[:1].upper(); tw = d.textlength(t, font=fo); d.text((cx - tw / 2, cy - size // 3), t, font=fo, fill=INK)


def img_avant(race, form, photos, path):
    start = datetime.fromisoformat(race['first_start'])
    today = start.astimezone(PARIS).date() == datetime.now(PARIS).date()
    im, d = base('#BFE0A0', 1); d = ImageDraw.Draw(im)
    pill(d, 56, 60, when(start), fill=Y)
    d.text((56, 140), 'Qui gagne', font=f(AB, 104), fill=INK)
    d.text((56, 258), "aujourd'hui ?" if today else 'demain ?', font=f(AB, 104), fill=INK)
    card(d, (56, 410, W - 56, 540))
    d.text((88, 428), race['name'], font=fit(d, race['name'], AB, 40, W - 176, 28), fill=INK)
    d.text((88, 486), f"{race.get('location') or ''}  ·  {race.get('series') or ''}".strip(' ·'), font=f(IB, 28), fill='#333333')
    # météo | terrain
    mid = W // 2
    card(d, (56, 576, mid - 14, 760)); d.text((88, 594), 'MÉTÉO', font=f(IB, 24), fill='#555555')
    wx = race.get('weather')
    if wx and wx.get('code') is not None:
        d.text((88, 636), f"{wx_label(wx['code'])} · {wx['tmin']}° à {wx['tmax']}°", font=fit(d, f"{wx_label(wx['code'])} · {wx['tmin']}° à {wx['tmax']}°", AB, 32, mid - 120, 24), fill=INK)
        bits = ([f"Pluie {wx['rain_prob']} %"] if wx.get('rain_prob') is not None else []) + [f"vent {wx['wind']} km/h"]
        d.text((88, 690), ' · '.join(bits), font=f(IB, 26), fill='#333333')
    else:
        d.text((88, 650), 'Prévisions à venir', font=f(IB, 28), fill='#333333')
    card(d, (mid + 14, 576, W - 56, 760)); d.text((mid + 46, 594), 'TERRAIN', font=f(IB, 24), fill='#555555')
    x, yy = mid + 46, 634
    for t in [s.capitalize() for s in (race.get('terrain') or [])][:4]:
        w = d.textlength(t, font=f(IB, 26)) + 36
        if x + w > W - 80: x, yy = mid + 46, yy + 58
        d.rounded_rectangle((x, yy, x + w, yy + 46), 23, fill='#E6F4D6', outline=INK, width=3); d.text((x + 18, yy + 8), t, font=f(IB, 26), fill=INK); x += w + 10
    # derniers vainqueurs | en forme
    card(d, (56, 796, mid - 14, 1140)); d.text((88, 814), 'DERNIERS VAINQUEURS', font=f(IB, 24), fill='#555555')
    pw = race.get('past_winners') or []
    for i, p in enumerate(pw[:5]):
        yy = 862 + i * 52
        d.text((88, yy), str(p['year']), font=f(IB, 28), fill='#555555'); d.text((176, yy), last_name(p['name']), font=fit(d, last_name(p['name']), IB, 28, mid - 210, 20), fill=INK)
    if not pw: d.text((88, 870), 'Première édition', font=f(IB, 28), fill=INK)
    card(d, (mid + 14, 796, W - 56, 1140)); d.text((mid + 46, 814), 'EN FORME', font=f(IB, 24), fill='#555555')
    for i, (name, n) in enumerate(form[:3]):
        yy = 880 + i * 86
        avatar(im, d, mid + 84, yy + 24, 64, photos.get(norm(name)), name)
        d.text((mid + 132, yy), last_name(name), font=fit(d, last_name(name), AB, 30, W - mid - 210, 20), fill=INK)
        d.text((mid + 132, yy + 38), f"{n} victoire{'s' if n > 1 else ''} cette saison", font=f(IB, 24), fill='#444444')
    cta(d)
    im.save(path, quality=92)


def img_resultats(race, photos, path):
    top = race['results_top'][:3]
    im, d = base('#F3E6C8', 2, snow=False); d = ImageDraw.Draw(im)
    pill(d, 56, 60, 'Résultats', fill=Y)
    loc = (race.get('location') or '').split(' (')[0] or race['name']
    fo = f(AB, 92); y = 140
    for l in wrap(d, f"{last_name(top[0]['name'])} gagne à {loc}", fo, W - 112)[:3]:
        d.text((56, y), l, font=fo, fill=INK); y += 106
    d.text((56, y + 4), race['name'], font=f(IB, 30), fill='#333333')
    # podium
    spots = {1: (W // 2, 700, '#FFD84D'), 2: (W // 2 - 320, 790, '#E3E3E3'), 3: (W // 2 + 320, 850, '#E8B48A')}
    for r in top:
        cx, ty, col = spots[r['pos']]
        bw = 290
        card(d, (cx - bw // 2, ty, cx + bw // 2, 1180), fill=col, r=20)
        t = str(r['pos']); tw = d.textlength(t, font=f(AB, 64)); d.text((cx - tw / 2, ty + 18), t, font=f(AB, 64), fill=INK)
        avatar(im, d, cx, ty - 110, 170, photos.get(norm(r['name'])), r['name'])
        nm = last_name(r['name']); fo2 = fit(d, nm, AB, 34, bw - 24, 20); tw = d.textlength(nm, font=fo2); d.text((cx - tw / 2, ty + 104), nm, font=fo2, fill=INK)
        tm = r.get('time') or ''; tw = d.textlength(tm, font=f(IB, 26)); d.text((cx - tw / 2, ty + 152), tm, font=f(IB, 26), fill='#333333')
    cta(d, 'Ton classement · lien en bio')
    im.save(path, quality=92)


# ---------- logique ----------
def series_tag(s):
    s = (s or '').lower()
    return next((v for k, v in TAGS.items() if k in s), '')


def place_tag(race):
    return '#' + norm((race.get('location') or '').split(' (')[0])


def caption_avant(race, form):
    start = datetime.fromisoformat(race['first_start'])
    loc = (race.get('location') or '').split(' (')[0]
    today = start.astimezone(PARIS).date() == datetime.now(PARIS).date()
    lines = [f"Qui gagne {'aujourd’hui' if today else 'demain'} à {loc} ? 🏁", '']
    wx = race.get('weather'); terr = ', '.join(race.get('terrain') or [])
    s = f"{race.get('series') or race['name']}, {when(start).lower().replace(' · ', ' à ')}."
    if wx and wx.get('code') is not None: s += f" {wx_label(wx['code'])}, {wx['tmin']} à {wx['tmax']}°."
    if terr: s += f" Terrain {terr}."
    lines += [s, '']
    pw = race.get('past_winners') or []
    bits = []
    if pw: bits.append(f"{pw[0]['name']} a gagné ici en {pw[0]['year']}.")
    if form: bits.append(f"En forme : {form[0][0]}, {form[0][1]} victoire{'s' if form[0][1] > 1 else ''} cette saison.")
    if bits: lines += [' '.join(bits), '']
    lines += ['Ton vainqueur en commentaire 👇', 'Fais ton prono dans l’app, lien en bio. Les paris ferment au départ.', '',
              'Envoie ça au pote qui va encore se planter 😏', '',
              ' '.join(t for t in ['#cyclocross', '#veldrijden', series_tag(race.get('series')), place_tag(race), '#cx'] if t)]
    return '\n'.join(lines)


def caption_res(race, nxt):
    top = race['results_top']
    loc = (race.get('location') or '').split(' (')[0]
    med = ['🥇', '🥈', '🥉']
    lines = [f"{top[0]['name']} s’impose à {loc} 🏆", '']
    lines += [f"{med[i]} {r['name']}" + (f" ({r['time']})" if i and r.get('time') else '') for i, r in enumerate(top[:3])]
    lines += ['', 'Tu l’avais vu venir ? Ton classement t’attend dans l’app, lien en bio.']
    if nxt: lines += ['', f"Prochaine course : {nxt['name']}, {when(datetime.fromisoformat(nxt['first_start'])).lower().replace(' · ', ' à ')} 👀"]
    lines += ['', ' '.join(t for t in ['#cyclocross', '#veldrijden', series_tag(race.get('series')), place_tag(race), '#cx'] if t)]
    return '\n'.join(lines)


def main():
    out = sys.argv[1]; os.makedirs(out, exist_ok=True)
    force = sys.argv[3] if len(sys.argv) > 3 and sys.argv[2] == '--force' else None
    now = datetime.now(timezone.utc)
    sel = 'id,name,series,location,first_start,weather,past_winners,terrain,results_top,gender'
    since = (now - timedelta(days=150)).isoformat().replace('+00:00', 'Z')
    races = get(f"{SB}/races?select={sel}&discipline=eq.cx&first_start=gte.{since}&order=first_start")
    for r in races: r['dt'] = datetime.fromisoformat(r['first_start'])
    riders = get(f"{SB}/riders?select=first_name,last_name,photo_url&photo_url=not.is.null&limit=5000")
    photos = {norm(f"{x['first_name']} {x['last_name']}"): x['photo_url'] for x in riders}
    qpath = os.path.join(out, 'queue.json')
    queue = json.load(open(qpath)) if os.path.exists(qpath) else []
    have = {q['key'] for q in queue}
    new = []
    for r in races:
        F = r.get('gender') == 'F'
        past = [x for x in races if x['dt'] < r['dt'] and x.get('results_top') and (x.get('gender') == 'F') == F]   # forme : mêmes courses (hommes ou dames)
        wins = {}
        for x in past: wins[x['results_top'][0]['name']] = wins.get(x['results_top'][0]['name'], 0) + 1
        form = sorted(wins.items(), key=lambda kv: (-kv[1], -max(x['dt'].timestamp() for x in past if x['results_top'][0]['name'] == kv[0])))
        loc_day = r['dt'].astimezone(PARIS).date()
        open_at = datetime.combine(loc_day - timedelta(days=1), datetime.min.time(), PARIS).replace(hour=18, minute=30)
        k = r['id'] + ':avant'
        if (force == k) or (k not in have and k not in SKIP and not r.get('results_top') and open_at <= now < r['dt'] - timedelta(minutes=30)):
            fn = f"{r['id']}-avant.jpg"; img_avant(r, form, photos, os.path.join(out, fn))
            new.append({'key': k, 'image_url': RAW + fn + '?v=' + now.strftime('%Y%m%d%H%M'), 'caption': caption_avant(r, form), 'created': now.isoformat()})
        k = r['id'] + ':reel'
        day_open = datetime.combine(loc_day, datetime.min.time(), PARIS).replace(hour=9)
        names = [n for n, _ in form][:2]
        for p_ in (r.get('past_winners') or []):
            if len(names) < 2 and p_['name'] not in names: names.append(p_['name'])
        if len(names) == 2 and ((force == k) or (k not in have and not r.get('results_top') and day_open <= now < r['dt'] - timedelta(minutes=30))):
            import reel
            loc = (r.get('location') or '').split(' (')[0]
            st = r['dt'].astimezone(PARIS); hh = f"{st.hour}h{st.minute:02d}"
            a, b = last_name(names[0]), last_name(names[1])
            fn = f"{r['id']}-reel.mp4"; reel.make_reel(f"Aujourd'hui · {loc}" + (' · Femmes' if F else ''), a, b, f"Départ {hh}", os.path.join(out, fn))
            cap = '\n'.join([f"{a} ou {b} ? 🏁", '', f"{r.get('series') or r['name']}{' dames' if F else ''} à {loc}, départ {hh}.", 'Ton vainqueur en commentaire 👇 et ton prono dans l’app, lien en bio.', '',
                             'Envoie ça au pote qui croit tout savoir sur le cross 😏', '',
                             ' '.join(t for t in ['#cyclocross', '#veldrijden', series_tag(r.get('series')), place_tag(r), '#cx'] if t)])
            new.append({'key': k, 'video_url': RAW + fn + '?v=' + now.strftime('%Y%m%d%H%M'), 'caption': cap, 'created': now.isoformat()})
        k = r['id'] + ':resultats'
        if (force == k) or (k not in have and r.get('results_top') and len(r['results_top']) >= 3 and r['dt'] <= now < r['dt'] + timedelta(hours=36)):
            nxt = next((x for x in races if x['dt'] > now and not x.get('results_top')), None)
            fn = f"{r['id']}-resultats.jpg"; img_resultats(r, photos, os.path.join(out, fn))
            new.append({'key': k, 'image_url': RAW + fn + '?v=' + now.strftime('%Y%m%d%H%M'), 'caption': caption_res(r, nxt), 'created': now.isoformat()})
    if new:
        queue = [q for q in queue if q['key'] not in {n['key'] for n in new}] + new
        json.dump(queue[-30:], open(qpath, 'w'), ensure_ascii=False, indent=1)
    print('nouveaux :', [n['key'] for n in new])


if __name__ == '__main__':
    main()
