"use client";
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="empty"><h3>Something went wrong</h3><p className="small">{error.digest ? `Reference: ${error.digest}` : error.message}</p><button className="btn btn-secondary" onClick={reset}>Try again</button></div>;
}
