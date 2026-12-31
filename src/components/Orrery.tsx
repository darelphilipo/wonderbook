import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import {
  ArrowLeft,
  Pause,
  Play,
} from '@phosphor-icons/react';
import {
  ORRERY_PLANETS,
  ORRERY_SPEEDS,
  nearestPlanet,
  orbitAngle,
  orbitPosition,
  planetById,
  planetStyle,
  type OrreryKind,
  type OrreryPlanet,
  type OrrerySpeed,
} from '../content/orrery';
import { OrreryStars } from './OrreryStars';
import '../styles/orrery.css';
import { storyPhotoSrc } from '../content/explore';
import { shelfColorStyle } from '../content/shelves';
import { copy, format } from '../i18n';
import { hapticTap } from '../platform/haptics';
import { playSound, stopSpaceOpen } from '../platform/sound';
import { usePhoneLayout } from '../hooks/usePhoneLayout';
import { useScrollFade } from '../hooks/useScrollFade';
import { Modal } from './Modal';

type OrreryProps = {
  onClose: () => void;
};

/** Half of the 56px tap circle around each planet. */
const TAP_REACH = 28;

/** Quarter pixels: smooth on phones, and boxes still measure exactly 56px. */
const quarter = (value: number) => Math.round(value * 4) / 4;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function kindLabel(kind: OrreryKind): string {
  if (kind === 'star') return copy.orrery.star;
  if (kind === 'dwarf') return copy.orrery.dwarf;
  return copy.orrery.planet;
}

/**
 * T15: the Solar System Orrery, loaded lazily from Explore so its planet
 * stories and photos stay out of the main bundle. Planets orbit the Sun on a
 * square stage; the Sun and the orbit rings never move. Tapping a planet marks it and opens its card
 * with a NASA photo, three stats and a story. Play/Pause and 1x/2x/3x speeds
 * are 56px targets, motion pauses when the tab is hidden, and the reader
 * follows reduced-motion by starting paused. Back closes the card first, then
 * leaves the orrery, through the shared overlay history stack.
 */
export function Orrery({ onClose }: OrreryProps) {
  const [playing, setPlaying] = useState(
    () => !document.hidden && !prefersReducedMotion(),
  );
  const [speed, setSpeed] = useState<OrrerySpeed>(1);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [cardId, setCardId] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const planetRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const shadeRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const elapsedRef = useRef(0);
  const { wrapRef, rowRef } = useScrollFade<HTMLDivElement>(true, []);
  const isPhone = usePhoneLayout();

  const cardPlanet = cardId ? planetById(cardId) : undefined;

  const paint = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const size = Math.min(stage.clientWidth, stage.clientHeight);
    if (size <= 0) return;

    for (const planet of ORRERY_PLANETS) {
      const node = planetRefs.current[planet.id];
      if (!node) continue;
      const point = orbitPosition(planet, elapsedRef.current, size);
      node.style.transform = `translate(${quarter(point.x)}px, ${quarter(point.y)}px)`;
      // The dark half always faces away from the Sun.
      const shade = shadeRefs.current[planet.id];
      if (shade) {
        shade.style.transform = `rotate(${orbitAngle(planet, elapsedRef.current).toFixed(3)}rad)`;
      }
    }
    stage.dataset.orreryElapsed = elapsedRef.current.toFixed(3);
  }, []);

  // Put every planet in place before the first paint.
  useLayoutEffect(() => {
    paint();
  }, [paint]);

  // The opening clip belongs to this screen: stop it however the screen closes.
  useEffect(() => stopSpaceOpen, []);

  useEffect(() => {
    if (!playing || cardId !== null) return;
    if (document.hidden) return;
    let frame = 0;
    let last = performance.now();
    const step = (now: number) => {
      if (document.hidden) {
        setPlaying(false);
        return;
      }
      const delta = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      elapsedRef.current += delta * speed;
      paint();
      frame = window.requestAnimationFrame(step);
    };
    frame = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frame);
  }, [playing, speed, cardId, paint]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onResize = () => paint();
    window.addEventListener('resize', onResize);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onResize);
      observer.observe(stage);
    }
    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [paint]);

  // Tap circles overlap near the Sun, so the whole sky takes the tap and opens
  // the planet whose center is nearest, up to 28px away. Keyboard and screen
  // reader clicks (detail 0) name the exact planet and go to its own button.
  const tapSky = (event: MouseEvent) => {
    if (event.detail === 0) return;
    const centers = ORRERY_PLANETS.flatMap(({ id }) => {
      const button = planetRefs.current[id];
      if (!button) return [];
      const box = button.getBoundingClientRect();
      const ball = button.querySelector('.orrery__body') ?? button;
      return [
        {
          id,
          x: box.x + box.width / 2,
          y: box.y + box.height / 2,
          radius: ball.getBoundingClientRect().width / 2,
        },
      ];
    });
    const id = nearestPlanet(centers, event.clientX, event.clientY, TAP_REACH);
    const planet = id && planetById(id);
    if (planet) openPlanet(planet);
  };

  const openPlanet = (planet: OrreryPlanet) => {
    stopSpaceOpen();
    playSound('planet');
    void hapticTap();
    setFocusedId(planet.id);
    setCardId(planet.id);
  };

  const closeCard = useCallback(() => {
    setCardId(null);
  }, []);

  const togglePlay = () => {
    playSound('tap');
    void hapticTap();
    setPlaying((current) => !current);
  };

  const pickSpeed = (step: OrrerySpeed) => {
    playSound('tap');
    void hapticTap();
    setSpeed(step);
  };

  const leaveOrrery = () => {
    playSound('back');
    void hapticTap();
    onClose();
  };

  const cardBackButton = (
    <button
      type="button"
      className="wb-btn wb-btn--ghost reader__back"
      data-orrery-card-back
      onClick={() => {
        playSound('back');
        void hapticTap();
        closeCard();
      }}
    >
      <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
      <span>{copy.explore.readerBack}</span>
    </button>
  );

  return (
    <>
      <Modal
        variant="fullscreen"
        labelledBy="orrery-title"
        onClose={onClose}
        panelClassName="orrery-page"
        barClassName="orrery-page__bar"
        topBar={
          <div className="orrery__top">
            <button
              type="button"
              className="wb-btn wb-btn--ghost orrery__back"
              data-orrery-back
              onClick={leaveOrrery}
            >
              <ArrowLeft weight="bold" aria-hidden="true" focusable="false" />
              <span className="sr-only">{copy.explore.readerBack}</span>
            </button>
            <div className="orrery__heading">
              <p className="sr-only" style={shelfColorStyle('space')}>
                {copy.explore.categories.space}
              </p>
              <h2 className="orrery__title" id="orrery-title">
                {copy.orrery.title}
              </h2>
              <p className="orrery__intro">{copy.orrery.intro}</p>
            </div>
          </div>
        }
      >
        <div className="orrery" data-orrery>
          <div className="orrery__sky">
            <OrreryStars />
          <div
            className="orrery__stage"
            ref={stageRef}
            data-orrery-stage
            data-orrery-playing={playing}
            data-orrery-spinning={playing && cardId === null}
            data-orrery-speed={speed}
            data-orrery-focused={focusedId ?? 'sun'}
            role="group"
            aria-label={copy.orrery.stageLabel}
            onClick={tapSky}
          >
            <div className="orrery__system">
              <svg
                className="orrery__orbits"
                viewBox="-200 -200 400 400"
                aria-hidden="true"
                focusable="false"
              >
                {ORRERY_PLANETS.filter((planet) => planet.orbit > 0).map(
                  (planet) => (
                    <circle
                      key={planet.id}
                      className="orrery__orbit"
                      cx="0"
                      cy="0"
                      r={200 * planet.orbit}
                    />
                  ),
                )}
              </svg>
              {ORRERY_PLANETS.map((planet) => (
                <button
                  key={planet.id}
                  type="button"
                  ref={(node) => {
                    planetRefs.current[planet.id] = node;
                  }}
                  className="orrery__planet"
                  data-orrery-planet={planet.id}
                  data-kind={planet.kind}
                  data-focused={focusedId === planet.id ? 'true' : undefined}
                  style={planetStyle(planet)}
                  aria-label={format(copy.orrery.planetAria, {
                    name: planet.name,
                  })}
                  onClick={(event) => {
                    if (event.detail === 0) openPlanet(planet);
                  }}
                >
                  {planet.ring && (
                    <span className="orrery__ring" aria-hidden="true" />
                  )}
                  <span className="orrery__body" aria-hidden="true">
                    {planet.spin && (
                      <span
                        className="orrery__map"
                        data-backwards={planet.spin < 0 ? 'true' : undefined}
                      />
                    )}
                    {planet.kind !== 'star' && (
                      <span
                        className="orrery__shade"
                        ref={(node) => {
                          shadeRefs.current[planet.id] = node;
                        }}
                      />
                    )}
                  </span>
                  {planet.ring && (
                    <span
                      className="orrery__ring orrery__ring--front"
                      aria-hidden="true"
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
          </div>

          <section className="orrery__sheet">
            <div
              className="orrery__controls"
              role="group"
              aria-label={copy.orrery.controlsLabel}
            >
              <button
                type="button"
                className="wb-btn orrery__play"
                data-orrery-play
                aria-pressed={playing}
                onClick={togglePlay}
              >
                {playing ? (
                  <Pause weight="fill" aria-hidden="true" focusable="false" />
                ) : (
                  <Play weight="fill" aria-hidden="true" focusable="false" />
                )}
                <span>{playing ? copy.orrery.pause : copy.orrery.play}</span>
              </button>
              <div
                className="orrery__speeds"
                role="group"
                aria-label={copy.orrery.speedLabel}
              >
                {ORRERY_SPEEDS.map((step) => (
                  <button
                    key={step}
                    type="button"
                    className="wb-btn wb-btn--ghost orrery__speed"
                    data-speed-step={step}
                    data-active={speed === step}
                    aria-pressed={speed === step}
                    aria-label={format(copy.orrery.speedAria, { step })}
                    onClick={() => pickSpeed(step)}
                  >
                    {format(copy.orrery.speedText, { step })}
                  </button>
                ))}
              </div>
            </div>

            <p className="sr-only" id="orrery-names">
              {copy.orrery.pickLabel}
            </p>
            <div
              className="shelf-scroll-wrap orrery__names-wrap"
              ref={wrapRef}
            >
              <div
                className="orrery__names"
                ref={rowRef}
                role="group"
                aria-labelledby="orrery-names"
              >
                {ORRERY_PLANETS.map((planet) => (
                  <button
                    key={planet.id}
                    type="button"
                    className="wb-btn wb-btn--ghost orrery__name"
                    data-orrery-name={planet.id}
                    style={planetStyle(planet)}
                    onClick={() => openPlanet(planet)}
                  >
                    <span className="orrery__dot" aria-hidden="true" />
                    {planet.name}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </Modal>

      {cardPlanet && (
        <Modal
          variant="page"
          labelledBy="orrery-planet-title"
          resetKey={cardPlanet.id}
          onClose={closeCard}
          panelClassName="reader-page orrery-card-page"
          barClassName="reader__bar"
          topBar={
            isPhone ? (
              <div className="reader__nav">{cardBackButton}</div>
            ) : (
              <span />
            )
          }
        >
          <div
            className="reader orrery-card"
            data-orrery-card={cardPlanet.id}
          >
            <div
              className="reader__head"
              style={shelfColorStyle('space')}
            >
              {!isPhone && <div className="reader__nav">{cardBackButton}</div>}
              <div className="reader__hero">
                <img
                  className="reader__photo"
                  src={storyPhotoSrc(cardPlanet.photo)}
                  alt={cardPlanet.photoAlt}
                  width="800"
                  height="533"
                  decoding="async"
                  data-orrery-photo={cardPlanet.id}
                  data-photo-fills={cardPlanet.photoFills || undefined}
                />
              </div>
              <p className="reader__photo-caption" aria-hidden="true">
                {cardPlanet.photoAlt}
              </p>
              <div className="reader__head-copy">
                <p
                  className="overlay__eyebrow reader__eyebrow"
                  data-orrery-kind={cardPlanet.kind}
                >
                  {kindLabel(cardPlanet.kind)}
                </p>
                <h2
                  className="overlay__title reader__title"
                  id="orrery-planet-title"
                >
                  {cardPlanet.name}
                </h2>
                <p className="reader__hook">{cardPlanet.hook}</p>
              </div>
            </div>
            <div className="reader__sheet">
              <div className="story-column">
                <div className="reader__text">
                  <div className="reader__facts">
                    <p className="story__facts-label">
                      {copy.orrery.statsLabel}
                    </p>
                    <ul className="story__facts orrery-card__stats">
                      <li className="story__fact" data-orrery-stat="size">
                        <strong>{copy.orrery.statSize}:</strong>{' '}
                        {cardPlanet.stats.size}
                      </li>
                      <li className="story__fact" data-orrery-stat="day">
                        <strong>{copy.orrery.statDay}:</strong>{' '}
                        {cardPlanet.stats.day}
                      </li>
                      <li className="story__fact" data-orrery-stat="year">
                        <strong>{copy.orrery.statYear}:</strong>{' '}
                        {cardPlanet.stats.year}
                      </li>
                    </ul>
                  </div>
                  <div
                    className="overlay__body reader__body reader__chunks orrery-card__story"
                    data-orrery-story
                  >
                    {cardPlanet.story.map((paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ))}
                  </div>
                  <p className="orrery-card__credit" data-orrery-credit>
                    {format(copy.explore.photoCredit, {
                      author: cardPlanet.photoAuthor,
                      license: cardPlanet.photoLicense,
                    })}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
