import type { Harmony } from '../outfit/harmony';

/** "Kleuren: neutraal met één accent", met de score op een stukje meetlint. */
export function HarmonyBadge({ harmony }: { harmony: Harmony }) {
  return (
    <p className="harmony" title={`Kleurharmonie: ${harmony.label}`}>
      <span className="harmony-tape" aria-hidden="true">
        <span style={{ width: `${harmony.score}%` }} />
      </span>
      <span>
        {harmony.reason}. Kleurharmonie {harmony.score} van 100.
      </span>
    </p>
  );
}
