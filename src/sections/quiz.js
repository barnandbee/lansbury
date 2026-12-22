// Your Year in Quiz Form (?season=quiz): pick a name, ten questions, a score and a year in review.
import { el, clear } from '../util/dom.js';
import { plural, ordinal } from '../util/format.js';
import { copyText } from '../util/copy.js';
import { setSound, sfx, soundOn } from '../util/sound.js';
import { SCENES } from '../quiz/scenes.js';
import { buildQuiz, shareText, verdict, yearInReview } from '../data/quiz.js';
import { seasonHref } from '../data/seasons.js';
import { colourVar } from '../theme/colours.js';
import { mastheadBlock, playerTag, spotifyLink, sprite } from './common.js';

export function renderQuiz({ model, seasons, season }) {
  const year = season.season;
  const finished = model.lastScoredRound >= model.totalRounds;
  document.title = 'Your Year in Quiz Form · The Lansbury Gazette';
  document.getElementById('est').textContent = 'No conferring';
  document.getElementById('dateline').textContent = `Your Year in Quiz Form · Lansbury League ${year}`;
  mastheadBlock('quiz', 'Pull-out quiz', year);
  clear(document.querySelector('.sitenav__list')).append(el('li', null, el('a', { href: seasonHref(seasons, year) }, `← Back to the ${year} season`)));

  const stage = el('div', { class: 'quiz' });
  const node = el('section', { class: 'section', id: 'quiz', 'aria-label': 'Your Year in Quiz Form' }, stage);
  const players = [...model.players].sort((a, b) => model.displayName(a).localeCompare(model.displayName(b), 'en', { sensitivity: 'base' }));

  /** Swap what's on stage. Keyboard and screen-reader users land on `target`. */
  function show(nodes, target) {
    clear(stage).append(...nodes);
    if (!target) return;
    target.focus({ preventScroll: true });
    if (stage.getBoundingClientRect().top < 0) stage.scrollIntoView({ block: 'start' });
  }

  function start(moveFocus) {
    const heading = el('h2', { class: 'section__title', tabindex: '-1' }, 'Your Year in Quiz Form');
    show([
      heading,
      el('p', { class: 'standfirst' }, `Ten questions: seven on your ${year}, three on everyone else’s. Pick your name to begin.`),
      finished ? null : el('p', { class: 'quiz__proof' }, `Proof copy: this covers ${model.lastScoredRound} of ${model.totalRounds} rounds, so some answers could still change.`),
      el('ul', { class: 'quiz__names' }, players.map((p) => el('li', null,
        el('button', { type: 'button', class: 'quiz__name', onclick: () => play(p) }, playerTag(model, p))))),
    ].filter(Boolean), moveFocus ? heading : null);
  }

  function pips(results, total, now = -1) {
    return el('div', { class: 'quiz__pips', 'aria-hidden': 'true' }, Array.from({ length: total }, (_, i) => el('span', {
      class: `quiz__pip${results[i] === true ? ' is-right' : results[i] === false ? ' is-wrong' : i === now ? ' is-now' : ''}`,
    }, results[i] === true ? '✓' : results[i] === false ? '✗' : '')));
  }

  function soundButton() {
    const label = () => `Sound: ${soundOn() ? 'on' : 'off'}`;
    const button = el('button', { type: 'button', class: 'quiz__sound', onclick: () => { setSound(!soundOn()); button.textContent = label(); } }, label());
    return button;
  }

  function play(player) {
    const quiz = buildQuiz(model, player);
    const results = [];

    function ask(i) {
      const q = quiz[i];
      const heading = el('h2', { class: 'quiz__question', id: 'quiz-question', tabindex: '-1' }, q.question);
      const reveal = el('div', { class: 'quiz__reveal', role: 'status' });
      const strip = el('div', null, pips(results, quiz.length, i));
      let locked = false;
      const ctx = {
        q, player,
        locked: () => locked,
        colour: (p) => colourVar(model, p),
        person: (p) => model.players.indexOf(p),
        pick: (cls, children, onclick) => el('button', { type: 'button', class: `pick ${cls}`, onclick }, children),
        /** Answer once, after whatever the scene wants to do first. */
        choose: async (k, theatre) => {
          if (locked) return;
          locked = true;
          scene.node.classList.add('is-locked');
          await theatre?.();
          if (scene.node.isConnected) answer(k);
        },
      };
      const scene = SCENES[q.scene](ctx);

      function answer(k) {
        const off = q.slide ? Math.abs(k - q.slide.value) : 0;
        const right = q.slide ? off <= q.slide.near : k === q.answer;
        results[i] = right;
        scene.picks?.forEach((b, j) => {
          b.disabled = true;
          if (j === q.answer) { b.classList.add('is-right'); b.append(el('span', { class: 'pick__mark' }, '✓ Correct')); }
          else if (j === k) { b.classList.add('is-wrong'); b.append(el('span', { class: 'pick__mark' }, '✗ Your answer')); }
        });
        scene.node.classList.add('is-answered', right ? 'is-won' : 'is-lost');
        scene.reveal?.(k, right);
        (right ? sfx.right : sfx.wrong)();
        clear(strip).append(pips(results, quiz.length));
        const last = i === quiz.length - 1;
        const next = el('button', { type: 'button', class: 'btn btn--solid', onclick: () => (last ? finish(player, results) : ask(i + 1)) }, last ? 'See how you did' : 'Next question');
        const verdict = !right ? 'Not quite. ' : off ? 'Close enough. ' : q.slide ? 'Spot on. ' : 'Correct. ';
        reveal.append(el('p', null, el('strong', null, verdict), off ? `You said ${k}. It was ` : '', q.reveal), next);
        next.focus({ preventScroll: true });
        next.scrollIntoView({ block: 'nearest' });
      }

      show([
        el('div', { class: 'quiz__progress' }, el('p', null, `${model.displayName(player)} · Question ${i + 1} of ${quiz.length}`), strip),
        heading,
        q.quote ? el('blockquote', { class: 'quiz__quote' }, `“${q.quote}”`) : null,
        el('div', { class: 'quiz__how' }, el('p', { class: 'quiz__hint' }, scene.hint), soundButton()),
        el('div', { role: 'group', 'aria-labelledby': 'quiz-question' }, scene.node),
        reveal,
      ].filter(Boolean), heading);
    }
    ask(0);
  }

  function finish(player, results) {
    const right = results.filter(Boolean).length;
    const score = el('h2', { class: 'quiz__score', tabindex: '-1', 'aria-label': `You scored ${right} out of ${results.length}` }, `${right}/${results.length}`);
    const copied = el('p', { class: 'quiz__copied', role: 'status' });
    const url = `${location.origin}${location.pathname}?season=quiz`;
    const text = shareText({ name: model.displayName(player), season: year, results, url });
    show([
      el('div', { class: 'quiz__result' },
        score,
        el('p', { class: 'quiz__verdict' }, verdict(right, results.length)),
        pips(results, results.length),
        el('div', { class: 'quiz__buttons' },
          el('button', { type: 'button', class: 'btn btn--solid', onclick: async () => {
            copied.textContent = (await copyText(text)) ? 'Copied. Paste it into the group chat.' : 'Couldn’t reach the clipboard. Try again, or use a different browser.';
          } }, 'Copy my score')),
        copied),
      review(player),
      el('div', { class: 'quiz__buttons' },
        el('button', { type: 'button', class: 'btn', onclick: () => play(player) }, 'Have another go'),
        el('button', { type: 'button', class: 'btn', onclick: () => start(true) }, 'Someone else’s turn')),
    ], score);
  }

  function review(player) {
    const y = yearInReview(model, player);
    const round = (s) => el('a', { href: seasonHref(seasons, year, `rounds/${s.round}`) }, `round ${s.round}`);
    const fact = (label, value, ...note) => el('div', null, el('dt', null, label), el('dd', null, value, el('span', { class: 'year__note' }, note)));
    const best = y.best;
    return el('section', { class: 'year', style: `--player:${colourVar(model, player)}`, 'aria-labelledby': 'year-name' },
      el('p', { class: 'year__label' }, `${year} in review`),
      el('h3', { class: 'year__name', id: 'year-name' }, y.name),
      y.type ? el('div', { class: 'year__type' }, sprite(y.type.key), el('div', null, el('p', null, el('strong', null, y.type.name)), el('p', null, y.type.tagline))) : null,
      el('dl', { class: 'year__facts' },
        fact(finished ? 'Finished' : 'Currently', `${ordinal(y.position)} of ${y.players}`, `${plural(y.total, 'point')} from ${plural(y.played, 'round')}`),
        fact('Round wins', String(y.wins), `and ${plural(y.podiums, 'top-three finish', 'top-three finishes')}`),
        best ? fact('Best song', `${best.track} — ${best.artist}`, `${plural(best.points, 'point')}, ${ordinal(best.rank)} in `, round(best), ' · ', spotifyLink(best.spotifyLink)) : null,
        y.fan ? fact('Biggest fan', model.displayName(y.fan.voter), `gave you ${plural(y.fan.points, 'point')}`) : null,
        y.rival ? fact('Closest rival', model.displayName(y.rival.player),
          y.rival.above === y.rival.below ? `dead level: ${y.rival.below}–${y.rival.above} over ${plural(y.rival.met, 'round')}`
            : `you finished higher ${y.rival.below} times, they did ${y.rival.above}`) : null,
        fact('Comments received', String(y.commentsReceived), 'some of them kind')));
  }

  start(false);
  return node;
}
