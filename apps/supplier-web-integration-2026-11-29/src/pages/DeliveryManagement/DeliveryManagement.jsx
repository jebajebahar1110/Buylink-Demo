import SupplierOperations from '../Operations/SupplierOperations';

export default function DeliveryManagement(props) {
  return <SupplierOperations {...props} mode="deliveries" />;
}
