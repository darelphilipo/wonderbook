/**
 * T8b: keeps the picked Top 10 list and scroll place across tab switches and
 * story visits. The state lives in memory for the current app session only.
 */
let pickedListId: string | null = null;
let scrollPlace: number | null = null;
let cardAnchor: { storyId: string; top: number } | null = null;

export function loadTop10ListId(): string | null {
  return pickedListId;
}

export function rememberTop10List(id: string): void {
  pickedListId = id;
}

export function rememberTop10Scroll(y = window.scrollY): void {
  if (Number.isFinite(y)) scrollPlace = y;
}

export function rememberTop10Anchor(
  storyId: string,
  tapped: HTMLElement | null,
): void {
  scrollPlace = window.scrollY;
  const card =
    tapped?.closest<HTMLElement>('[data-top10-card]') ??
    document.querySelector<HTMLElement>(`[data-top10-card="${storyId}"]`);
  cardAnchor = card
    ? { storyId, top: card.getBoundingClientRect().top }
    : null;
}

export function restoreTop10Place(): void {
  if (scrollPlace === null) return;
  const maxScroll = Math.max(
    0,
    document.documentElement.scrollHeight - window.innerHeight,
  );
  const clamp = (value: number) => Math.min(Math.max(0, value), maxScroll);
  let target = clamp(scrollPlace);
  window.scrollTo(0, target);
  if (cardAnchor) {
    const card = document.querySelector<HTMLElement>(
      `[data-top10-card="${cardAnchor.storyId}"]`,
    );
    if (card) {
      const shift = card.getBoundingClientRect().top - cardAnchor.top;
      if (Math.abs(shift) >= 0.5) {
        target = clamp(target + shift);
        window.scrollTo(0, target);
      }
    }
  }
  scrollPlace = target;
}

export function clearTop10Anchor(): void {
  cardAnchor = null;
}

export function forgetTop10Place(): void {
  pickedListId = null;
  scrollPlace = null;
  cardAnchor = null;
}
