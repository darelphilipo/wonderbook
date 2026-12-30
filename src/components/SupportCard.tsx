import { useEffect, useRef, useState } from 'react';
import {
  calculateProgress,
  loadProgressSnapshot,
} from '../content/progress';
import { PRODUCTS, SUPPORT_CARD_STORIES } from '../content/store';
import { copy, format } from '../i18n';
import {
  buy,
  loadPrices,
  type BuyResult,
  type StorePrice,
} from '../platform/purchases';

const RESULT_COPY: Record<BuyResult, string> = {
  bought: copy.parents.supportBought,
  cancelled: copy.parents.supportCancelled,
  waiting: copy.parents.supportWaiting,
  failed: copy.parents.supportFailed,
};

type SupportSummary = {
  stories: number;
  drawings: number;
};

type SupportCardProps = {
  nickname: string;
};

/** One calm support card in Parents' Corner. Hidden until a store has a price
 * and the reader in use has finished enough stories. */
export function SupportCard({ nickname }: SupportCardProps) {
  const [prices, setPrices] = useState<StorePrice[]>([]);
  const [summary, setSummary] = useState<SupportSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const busyRef = useRef(false);
  const aliveRef = useRef(true);
  const messageRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    aliveRef.current = true;
    let live = true;
    void loadPrices().then((loaded) => {
      if (live) setPrices(loaded);
    });
    return () => {
      live = false;
      aliveRef.current = false;
    };
  }, []);

  useEffect(() => {
    let live = true;
    const loadCounts = async () => {
      const stats = calculateProgress(await loadProgressSnapshot());
      if (!live) return;
      setSummary({
        stories: stats.stories.total,
        drawings: stats.drawings,
      });
    };
    void loadCounts().catch(() => {
      if (live) setSummary(null);
    });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (message && messageRef.current) {
      messageRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [message]);

  const supportPrices = prices.filter((entry) =>
    PRODUCTS.some(
      (product) => product.id === entry.id && product.kind === 'support',
    ),
  );

  if (
    supportPrices.length === 0 ||
    !summary ||
    summary.stories < SUPPORT_CARD_STORIES
  ) {
    return null;
  }

  const displayName = nickname.trim() || copy.parents.supportChildName;
  const progressLine =
    summary.drawings === 0
      ? format(copy.parents.supportProgress, {
          name: displayName,
          stories: summary.stories,
        })
      : summary.drawings === 1
        ? format(copy.parents.supportProgressOneDrawing, {
            name: displayName,
            stories: summary.stories,
          })
        : format(copy.parents.supportProgressDrawings, {
            name: displayName,
            stories: summary.stories,
            drawings: summary.drawings,
          });

  const onSupport = (id: string) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setMessage('');
    void buy(id).then((result) => {
      if (!aliveRef.current) return;
      busyRef.current = false;
      setBusy(false);
      setMessage(RESULT_COPY[result]);
    });
  };

  return (
    <section className="parents-support" data-support-card>
      <h2 className="parents-support__title">{copy.parents.supportTitle}</h2>
      <p className="parents-support__progress" data-support-progress>
        {progressLine}
      </p>
      <p className="parents-support__body">{copy.parents.supportBody}</p>
      <div className="parents-support__buttons">
        {supportPrices.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className="wb-btn wb-btn--ghost parents-support__button"
            data-support-buy={entry.id}
            disabled={busy}
            onClick={() => onSupport(entry.id)}
          >
            {format(copy.parents.supportButton, { price: entry.price })}
          </button>
        ))}
      </div>
      {message && (
        <p
          className="parents-support__message"
          data-support-message
          role="status"
          ref={messageRef}
        >
          {message}
        </p>
      )}
    </section>
  );
}
