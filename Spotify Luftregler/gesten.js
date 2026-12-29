// Macht aus 21 Handpunkten die Gesten "offen", "faust", "zwei", "andere" und "keine".
class Gesten {
  constructor(aktion) { this.a = aktion; this.roh = 'keine'; this.seit = 0; this.bereit = true; this.anker = null; this.verlauf = []; this.spur = []; this.sperre = 0 }
  static form(h, ar = 4 / 3) {
    const d = (i, j) => Math.hypot((h[i].x - h[j].x) * ar, h[i].y - h[j].y);
    const lang = [8, 12, 16, 20].map(t => d(t, 0) > d(t - 2, 0) * 1.12);
    if (lang.every(Boolean)) return 'offen';
    if (lang[0] && lang[1] && !lang[2] && !lang[3]) return 'zwei';
    if ([8, 12, 16, 20].every(t => d(t, 0) < d(t - 2, 0) * 1.02)) return 'faust';
    return 'andere';
  }
  // Beim Loslassen auf den Wert von vor rund einer halben Sekunde zurück: das Senken der Hand soll nicht leiser machen
  loslassen(t) {
    if (this.anker && this.verlauf.length) {
      const alt = this.verlauf.filter(v => v.t <= this.seit - 450).pop() || this.verlauf[0];
      this.a.setVol(alt.v);
    }
    this.anker = null; this.verlauf = [];
  }
  // Offene Hand schnell zur Seite: +1 = nach rechts (aus Sicht der Person), -1 = nach links
  wischen(h, g, t, ar) {
    if (g === 'faust') this.spur = [];
    if (!h || g === 'faust') return false;                            // kurze Aussetzer bei schneller Bewegung sind erlaubt
    this.spur = this.spur.filter(p => p.t > t - 700);
    this.spur.push({ t, x: h[9].x, y: h[9].y, v: this.a.vol(), offen: g === 'offen' });
    if (t < this.sperre) return false;
    const a = this.spur[0], dx = h[9].x - a.x, dy = h[9].y - a.y;
    if (Math.abs(dx) < .27 || Math.abs(dx) * ar < 2 * Math.abs(dy) || this.spur.filter(p => p.offen).length < this.spur.length / 2) return false;
    this.a.setVol(a.v); this.anker = null; this.verlauf = []; this.spur = [];
    this.sperre = t + 900;                                           // Zurückholen der Hand zählt nicht
    this.a.wisch(dx < 0 ? 1 : -1);                                   // Kamerabild ist nicht gespiegelt
    return true;
  }
  schritt(h, t, ar) {
    const g = h ? Gesten.form(h, ar) : 'keine';
    if (g !== this.roh) { this.roh = g; this.seit = t }
    if (this.wischen(h, g, t, ar)) return g;
    const dauer = t - this.seit;
    if (g === 'offen') {
      const y = (h[0].y + h[5].y + h[17].y) / 3;                    // Handfläche, ruhiger als Fingerspitzen
      if (!this.anker) { if (dauer >= 250 && t >= this.sperre) { this.anker = { y, v: this.a.vol(), glatt: y }; this.verlauf = [{ t, v: this.anker.v }] } }
      else {
        const k = this.anker; k.glatt += (y - k.glatt) * .45;
        const ziel = k.v + (k.y - k.glatt) * 1.7;                     // gut halbe Bildhöhe = ganzer Regelweg
        const v = Math.min(1, Math.max(0, ziel));
        if (ziel !== v) k.v += v - ziel;                             // am Anschlag nicht "überdrehen"
        this.a.setVol(v); this.verlauf.push({ t, v }); if (this.verlauf.length > 60) this.verlauf.shift();
      }
      if (dauer > 200) this.bereit = true;
    } else {
      if (this.anker && (g === 'faust' || g === 'zwei' || dauer > 250)) this.loslassen(t);
      if (g === 'keine' && dauer > 600) this.bereit = true;
      if (this.bereit && g === 'faust' && dauer >= 250) { this.bereit = false; this.a.faust() }
      if (this.bereit && g === 'zwei' && dauer >= 400) { this.bereit = false; this.a.zwei() }
    }
    return g;
  }
}
if (typeof module !== 'undefined') module.exports = Gesten;
