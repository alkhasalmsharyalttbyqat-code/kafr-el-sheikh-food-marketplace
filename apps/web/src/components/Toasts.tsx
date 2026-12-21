export interface ToastItem {
  readonly id: number;
  readonly message: string;
  readonly tone: 'success' | 'error';
}

export function Toasts({
  items,
  onDismiss,
}: {
  items: readonly ToastItem[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div className="toasts" aria-live="polite">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`toast toast--${item.tone}`}
          onClick={() => onDismiss(item.id)}
        >
          {item.message}
        </button>
      ))}
    </div>
  );
}
