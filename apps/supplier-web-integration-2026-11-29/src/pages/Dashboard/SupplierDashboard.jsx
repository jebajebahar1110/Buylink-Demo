import './SupplierDashboard.css';

export default function SupplierDashboard({ title, message }) {
  return <section className="dashboard-page po-page">
    <h2>{title}</h2>
    <p role="status">{message}</p>
  </section>;
}
