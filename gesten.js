// Entscheidet, wessen Hand zählt, und macht aus 21 Handpunkten Gesten.
// Ablauf: nahe Hand offen und ruhig hochhalten -> aktiv -> Gesten zählen -> Hand weg oder andere Haltung -> wieder inaktiv
const STUFEN = {               // groesse: Handfläche im Verhältnis zur Bildhöhe (klein = weit weg), laden: Haltezeit zum Aktivieren
  streng: { groesse: .19, laden: 900, ruhe: .035, winkel: 30 },
  normal: { groesse: .15, laden: 600, ruhe: .05, winkel: 38 },
  locker: { groesse: .09, laden: 350, ruhe: .08, winkel: 50 },
};
class Gesten {
  constructor(aktion, stufe = 'normal') { this.a = aktion; this.stelle(stufe); this.aus() }
  stelle(stufe) { this.s = STUFEN[stufe] || STUFEN.normal }
  aus() {
    this.aktiv = false; this.anker = null; this.verlauf = []; this.spur = []; this.sperre = 0;
    this.roh = 'keine'; this.seit = 0; this.bereit = true; this.ladeStart = null; this.ladeOrt = null; this.letzte = null; this.gut = 0;
  }
  static form(h, ar = 4 / 3) {
    const d = (i, j) => Math.hypot((h[i].x - h[j].x) * ar, h[i].y - h[j].y);
    const lang = [8, 12, 16, 20].map(t => d(t, 0) > d(t - 2, 0) * 1.12);
    if (lang.every(Boolean)) return 'offen';
    if (lang[0] && lang[1] && !lang[2] && !lang[3]) return 'zwei';
    if ([8, 12, 16, 20].every(t => d(t, 0) < d(t - 2, 0) * 1.02)) return 'faust';
    return 'andere';
  }
  static masse(h, ar) {        // Ort in Bildhöhen, Größe der Handfläche, Neigung gegen die Senkrechte in Grad
    const dx = (h[9].x - h[0].x) * ar, dy = h[0].y - h[9].y;
    return { h, x: h[9].x * ar, y: h[9].y, g: Math.hypot(dx, dy, ((h[5].x - h[17].x) * ar) * .5), w: Math.abs(Math.atan2(dx, dy)) * 57.3 };
  }
  waehle(haende, t, ar) {
    const m = haende.map(h => Gesten.masse(h, ar)).filter(m => m.g >= this.s.groesse * (this.aktiv ? .75 : 1));
    if (!m.length) return null;
    const l = this.letzte;
    if (l && t - l.t < 1200) { // dieselbe Hand weiterverfolgen, keine fremde übernehmen
      const weg = c => Math.hypot(c.x - l.x, c.y - l.y), radius = Math.min(.8, .3 + (t - l.t) / 1000 * 1.5);
      const n = m.filter(c => weg(c) < radius && c.g > l.g * .55 && c.g < l.g * 1.8).sort((a, b) => weg(a) - weg(b))[0];
      if (n || this.aktiv) return n || null;
    }
    return m.sort((a, b) => b.g - a.g)[0];
  }
  // Beim Loslassen auf den Wert von vor rund einer halben Sekunde zurück: das Senken der Hand soll nicht leiser machen
  loslassen() {
    if (this.anker && this.verlauf.length) this.a.setVol((this.verlauf.filter(v => v.t <= this.seit - 450).pop() || this.verlauf[0]).v);
    this.anker = null; this.verlauf = [];
  }
  // Offene Hand schnell zur Seite: +1 = nach rechts (aus Sicht der Person), -1 = nach links
  wischen(m, g, t) {
    if (g === 'faust') this.spur = [];
    if (!m || g === 'faust') return false;                            // kurze Aussetzer bei schneller Bewegung sind erlaubt
    this.spur = this.spur.filter(p => p.t > t - 700);
    this.spur.push({ t, x: m.x, y: m.y, v: this.a.vol(), offen: g === 'offen' });
    if (t < this.sperre) return false;
    const a = this.spur[0], dx = m.x - a.x, dy = m.y - a.y;
    if (Math.abs(dx) < .36 || Math.abs(dx) < 2 * Math.abs(dy) || this.spur.filter(p => p.offen).length < this.spur.length / 2) return false;
    this.a.setVol(a.v); this.anker = null; this.verlauf = []; this.spur = [];
    this.sperre = t + 900;                                           // Zurückholen der Hand zählt nicht
    this.a.wisch(dx < 0 ? 1 : -1);                                   // Kamerabild ist nicht gespiegelt
    return true;
  }
  schritt(haende, t, ar) {
    const m = this.waehle(haende || [], t, ar), g = m ? Gesten.form(m.h, ar) : 'keine';
    const raus = (ladung = 0) => ({ hand: m?.h || null, geste: this.aktiv ? g : 'keine', aktiv: this.aktiv, ladung });
    if (m) this.letzte = { x: m.x, y: m.y, g: m.g, t };
    if (!this.aktiv) {
      if (!m || g !== 'offen' || m.w > this.s.winkel) { this.ladeStart = null; return raus() }
      if (this.ladeStart === null || Math.hypot(m.x - this.ladeOrt.x, m.y - this.ladeOrt.y) > this.s.ruhe) { this.ladeStart = t; this.ladeOrt = m }
      const l = Math.min(1, (t - this.ladeStart) / this.s.laden);
      if (l < 1) return raus(l);
      const letzte = this.letzte; this.aus(); this.letzte = letzte; this.aktiv = true; this.roh = 'offen'; this.seit = t; this.gut = t; this.a.an?.();
      return raus(1);
    }
    // Nur aufrechte, klare Haltungen zählen; sonst nach gut einer Sekunde wieder schlafen
    const klar = m && g !== 'andere' && m.w < this.s.winkel + 10;
    if (klar) this.gut = t;
    if (g !== this.roh) { this.roh = g; this.seit = t }
    if (t - this.gut > 1200) { this.loslassen(); this.aus(); return raus() }
    if (this.wischen(m, g, t)) return raus(1);
    const dauer = t - this.seit;
    if (g === 'offen' && klar) {
      if (!this.anker) { if (dauer >= 250 && t >= this.sperre) { this.anker = { y: m.y, v: this.a.vol(), glatt: m.y }; this.verlauf = [{ t, v: this.anker.v }] } }
      else {
        const k = this.anker; k.glatt += (m.y - k.glatt) * .45;
        let ab = k.y - k.glatt; ab = Math.sign(ab) * Math.max(0, Math.abs(ab) - .025);   // Zittern ignorieren
        const ziel = k.v + ab * 1.7, v = Math.min(1, Math.max(0, ziel));
        if (ziel !== v) k.v += v - ziel;                             // am Anschlag nicht "überdrehen"
        this.a.setVol(v); this.verlauf.push({ t, v }); if (this.verlauf.length > 60) this.verlauf.shift();
      }
      if (dauer > 200) this.bereit = true;
    } else {
      if (this.anker && (!klar || g !== 'offen') && (g === 'faust' || g === 'zwei' || dauer > 250 || (m && !klar))) this.loslassen();
      if (klar && m.w < this.s.winkel && this.bereit && g === 'faust' && dauer >= 350) { this.bereit = false; this.a.faust() }
      if (klar && m.w < this.s.winkel && this.bereit && g === 'zwei' && dauer >= 450) { this.bereit = false; this.a.zwei() }
    }
    return raus(1);
  }
}
if (typeof module !== 'undefined') module.exports = Gesten;
