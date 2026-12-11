export function Loading({ message = 'Loading...' }) {
  return (
    <div className="loading-container">
      <div className="spinner" aria-hidden="true"></div>
      <p className="loading-message">{message}</p>
    </div>
  );
}
