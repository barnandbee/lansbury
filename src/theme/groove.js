// The warped record behind the Acid Jazz theme. Drawn from sines, so there is no image to load.
const N = 64;

/** One closed, wobbling groove of mean radius r. Neighbouring grooves are slightly out of phase, so the wobble swirls. */
export function groovePath(r, turn) {
  const pts = [];
  for (let k = 0; k < N; k += 1) {
    const a = (k / N) * Math.PI * 2;
    const rr = r * (1 + 0.11 * Math.sin(3 * a + turn) + 0.05 * Math.sin(5 * a - turn * 1.6));
    pts.push([rr * Math.cos(a), rr * Math.sin(a)]);
  }
  const f = (n) => n.toFixed(1);
  const mid = (p, q) => `${f((p[0] + q[0]) / 2)} ${f((p[1] + q[1]) / 2)}`;
  let d = `M${mid(pts[N - 1], pts[0])}`;
  for (let k = 0; k < N; k += 1) d += `Q${f(pts[k][0])} ${f(pts[k][1])} ${mid(pts[k], pts[(k + 1) % N])}`;
  return `${d}Z`;
}

const BANDS = ['#ff4f9a', '#ffb000', '#2f0a45', '#ff6a13', '#d4f534', '#7a1fa2'];

function record() {
  const rings = [];
  for (let i = 0; i < 30; i += 1) {
    const r = 760 - i * 25;
    rings.push(`<path d="${groovePath(r, i * 0.17)}" fill="${BANDS[i % BANDS.length]}"/>`);
  }
  return `<svg class="groove__record" viewBox="-700 -700 1400 1400" focusable="false">${rings.join('')}</svg>
<svg width="0" height="0" focusable="false"><filter id="groove-melt" x="-5%" y="-15%" width="110%" height="130%">
<feTurbulence type="fractalNoise" baseFrequency="0.009 0.014" numOctaves="1" seed="8"/>
<feDisplacementMap in="SourceGraphic" scale="46" xChannelSelector="R" yChannelSelector="G"/>
<feGaussianBlur stdDeviation="0.6"/></filter></svg>`;
}

/** Outline version, used as a CSS mask in the corner of each section. */
function outline() {
  const rings = [];
  for (let i = 0; i < 17; i += 1) rings.push(`<path d="${groovePath(420 - i * 24, i * 0.2)}"/>`);
  const s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-500 -500 1000 1000"><g fill="none" stroke="#000" stroke-width="9">${rings.join('')}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(s)}")`;
}

/** Put the record on, or take it off. Only built the first time the theme is used. */
export function setGroove(on) {
  const masthead = document.querySelector('.masthead');
  if (!masthead) return;
  let node = masthead.querySelector('.groove');
  if (on && !node) {
    node = document.createElement('div');
    node.className = 'groove';
    node.setAttribute('aria-hidden', 'true');
    node.innerHTML = record(); // built from the constants above, never from league data
    masthead.prepend(node);
    document.documentElement.style.setProperty('--groove', outline());
  } else if (!on && node) {
    node.remove();
    document.documentElement.style.removeProperty('--groove');
  }
}
