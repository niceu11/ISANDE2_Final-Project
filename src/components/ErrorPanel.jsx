export default function ErrorPanel({ reason, onRetry }) {
  return (
    <div className="error-panel" role="alert">
      <p className="error-panel-text">
        Couldn't load this page: {reason}. Check that the backend is running, then try again.
      </p>
      <button type="button" className="btn btn-secondary" onClick={onRetry}>
        Try again
      </button>
    </div>
  );
}
