import './PaymentStatus.css';

// Active Supplier Portal invoice and payment workflows are mounted in App.jsx
// via SupplierOperations (mode="finance"). This lightweight fallback view is kept
// strictly for standalone compatibility without duplicating portal API calls.
export default function PaymentStatus({
  title = 'Payment Status',
  message = 'Open Payment Status from the Supplier Portal sidebar to inspect invoices and published payments.'
}) {
  return <section className="payment-page po-page">
    <h2>{title}</h2>
    <p role="status">{message}</p>
  </section>;
}
