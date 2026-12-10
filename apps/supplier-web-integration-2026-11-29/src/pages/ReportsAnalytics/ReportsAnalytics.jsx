import './ReportsAnalytics.css';

export default function ReportsAnalytics({ title, message }) {
  return <section className="reports-page po-page">
    <h2>{title}</h2>
    <p role="status">{message}</p>
  </section>;
}
