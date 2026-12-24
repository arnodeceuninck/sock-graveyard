import React, { useEffect, useRef, useState } from 'react';
import Sock, { Pattern } from '../landing/Sock';
import '../landing/landing.css';

const src = (asset: any): string => (typeof asset === 'string' ? asset : asset.uri ?? asset.default ?? asset);

const STONE = src(require('../../assets/landing/stone.webp'));
const PHOTOGRAPH = src(require('../../assets/landing/photograph.webp'));
const BURY = src(require('../../assets/landing/bury.webp'));
const REUNITE = src(require('../../assets/landing/reunite.webp'));

interface Grave {
  name: string;
  pattern: Pattern;
  looks: string;
}

const GRAVES: Grave[] = [
  { name: 'Gerald', pattern: 'wide', looks: 'wide red stripes' },
  { name: 'Mabel', pattern: 'dots', looks: 'yellow dots' },
  { name: 'Hugo', pattern: 'argyle', looks: 'teal diamonds' },
  { name: 'Otis', pattern: 'thin', looks: 'thin red stripes' },
  { name: 'Wanda', pattern: 'zigzag', looks: 'an orange zigzag' },
  { name: 'Fleur', pattern: 'toes', looks: 'a green heel and toe' },
];

// What comes out of the dryer, in order
const LAUNDRY: Pattern[] = ['thin', 'argyle', 'dots'];

export default function LandingScreen({ navigation }: any) {
  const [round, setRound] = useState(0);
  const [reunited, setReunited] = useState(false);
  const [wrong, setWrong] = useState<Grave | null>(null);
  const nextButton = useRef<HTMLButtonElement>(null);

  const finished = round >= LAUNDRY.length;
  const found = finished ? null : LAUNDRY[round];
  const gone = LAUNDRY.slice(0, reunited ? round + 1 : round);
  const partner = GRAVES.find((grave) => grave.pattern === found);

  useEffect(() => {
    if (reunited) nextButton.current?.focus({ preventScroll: true });
  }, [reunited]);

  const dig = (grave: Grave) => {
    if (finished || reunited || gone.includes(grave.pattern)) return;
    if (grave.pattern === found) {
      setWrong(null);
      setReunited(true);
    } else {
      setWrong(grave);
    }
  };

  const hangNext = () => {
    setReunited(false);
    setRound(round + 1);
  };

  const startOver = () => {
    setRound(0);
    setReunited(false);
    setWrong(null);
  };

  // Real links, so that they can be opened in a new tab or copied
  const go = (screen: string) => (event: React.MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    navigation.navigate(screen);
  };

  let message: string;
  if (finished) message = 'Three pairs back in the drawer. The others are still waiting.';
  else if (reunited) message = `That's ${partner?.name}'s other half. Back in the drawer, both of them.`;
  else if (wrong) message = `No, ${wrong.name} has ${wrong.looks}. Try another grave.`;
  else message = 'This one just came out of the dryer alone. Which grave is its other half in?';

  return (
    <div className="landing">
      <div className="sky">
        <svg className="stars" aria-hidden="true">
          {[[27, 3], [34, 8], [42, 4], [51, 9], [58, 3], [67, 7], [73, 2], [97, 24], [99, 41], [2, 15], [1, 38], [98, 62]].map(
            ([x, y], i) => (
              <circle key={x} cx={`${x}%`} cy={`${y}%`} r={i % 3 === 0 ? 1.8 : 1.1} fill="#f3f1ea" />
            )
          )}
        </svg>

        <header className="top">
          <span className="wordmark">Sock Graveyard</span>
          <a href="/login" onClick={go('Login')}>Log in</a>
        </header>

        <main className="opening">
          <div className="pitch">
            <h1>Every single sock has another half somewhere</h1>
            <p>
              Photograph the socks that come out of the wash alone. Sock Graveyard keeps them until the other one
              turns up, then shows you which one it belongs to.
            </p>
            <a className="button" href="/register" onClick={go('Register')}>Start your graveyard</a>
          </div>

          <div className="line">
            <svg className="rope" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true">
              <path d="M0 6Q200 44 400 6" fill="none" stroke="#b9b3a4" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
            <div className={reunited ? 'hanging hanging-pair' : 'hanging'}>
              {found ? (
                <>
                  <div className="peg" key={round}>
                    <Sock id="found" pattern={found} />
                  </div>
                  {reunited && (
                    <div className="peg peg-arriving">
                      <Sock id="partner" pattern={found} flip />
                    </div>
                  )}
                </>
              ) : (
                <div className="empty-line" />
              )}
            </div>
            <p className="message" role="status">{message}</p>
            <div className="after">
              {reunited && (
                <button ref={nextButton} type="button" className="quiet" onClick={hangNext}>
                  {round + 1 < LAUNDRY.length ? 'Hang up the next sock' : 'Empty the line'}
                </button>
              )}
              {finished && (
                <button type="button" className="quiet" onClick={startOver}>Bury them again</button>
              )}
            </div>
          </div>
        </main>

        <ul className="graves" aria-label="Buried socks">
          {GRAVES.map((grave) => {
            const empty = gone.includes(grave.pattern);
            return (
              <li key={grave.name}>
                <button
                  type="button"
                  className={empty ? 'grave grave-empty' : 'grave'}
                  onClick={() => dig(grave)}
                  disabled={empty}
                  aria-label={empty ? `${grave.name}, reunited` : `${grave.name}, ${grave.looks}`}
                >
                  <img src={STONE} alt="" width="405" height="420" />
                  <span className="resident">
                    <Sock id={`grave-${grave.pattern}`} pattern={grave.pattern} asleep />
                  </span>
                  <span className="name">{grave.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <section className="ground">
        <h2>How a sock ends up here</h2>
        <ol className="steps">
          <li>
            <img src={PHOTOGRAPH} alt="" width="398" height="423" loading="lazy" />
            <div>
              <h3>You photograph it</h3>
              <p>
                Take a picture or pick one from your phone. The background is cut away, so only the sock is left.
              </p>
            </div>
          </li>
          <li>
            <img src={BURY} alt="" width="407" height="426" loading="lazy" />
            <div>
              <h3>It gets a headstone</h3>
              <p>
                If nobody matches, it goes into your graveyard with a number and a date. It can stay as long as it
                needs to.
              </p>
            </div>
          </li>
          <li>
            <img src={REUNITE} alt="" width="566" height="640" loading="lazy" />
            <div>
              <h3>Its other half turns up</h3>
              <p>
                Every new sock is compared with the ones you buried, and the closest lookalikes come up first. You
                decide whether they belong together.
              </p>
            </div>
          </li>
        </ol>
      </section>

      <section className="ground questions">
        <h2>Before you start digging</h2>
        <dl>
          <div>
            <dt>What does it cost?</dt>
            <dd>
              Nothing. It's a hobby project by <a href="https://arnodece.com">Arno Deceuninck</a>.
            </dd>
          </div>
          <div>
            <dt>Who can see my socks?</dt>
            <dd>Only you. Location data is removed from every photo you upload.</dd>
          </div>
          <div>
            <dt>Can it tell two black socks apart?</dt>
            <dd>
              Often not. It goes by what is visible in the photo, and plain black socks all look alike. That's why it
              suggests and you decide.
            </dd>
          </div>
          <div>
            <dt>Do I need to install something?</dt>
            <dd>No. It runs in your browser, on a phone or a computer.</dd>
          </div>
          <div>
            <dt>Can I remove a sock?</dt>
            <dd>Yes. Delete it and its photos are gone from the server too.</dd>
          </div>
        </dl>
      </section>

      <section className="ground farewell">
        <h2>Check behind the dryer first</h2>
        <p>Not there? Then it's time for a small ceremony.</p>
        <a className="button" href="/register" onClick={go('Register')}>Start your graveyard</a>
      </section>

      <footer className="ground bottom">
        <a href="/terms" onClick={go('Terms')}>Terms of Service</a>
        <a href="/privacy" onClick={go('PrivacyPolicy')}>Privacy Policy</a>
        <a href="https://github.com/arnodeceuninck/sock-graveyard">Source code</a>
        <a href="mailto:socks@arnodece.com">socks@arnodece.com</a>
      </footer>
    </div>
  );
}
