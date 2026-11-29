export default function LetterGrid({ letters = [], activeIndex = -1 }) {
  return (
    <div className="letter-grid" role="list" aria-label="Recovered letters">
      {Array.from({ length: 30 }, (_, i) => {
        const ch = letters[i];
        const filled = Boolean(ch);
        const active = i === activeIndex;
        return (
          <div
            key={i}
            role="listitem"
            className={[
              'letter-cell',
              filled ? 'is-filled' : 'is-empty',
              active ? 'is-active' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            style={{ '--i': i }}
          >
            <span className="letter-index">{String(i + 1).padStart(2, '0')}</span>
            <span className="letter-char">{filled ? ch : '·'}</span>
          </div>
        );
      })}
    </div>
  );
}
