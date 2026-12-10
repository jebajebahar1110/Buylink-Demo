import ManagementPage from '../../components/common/ManagementPage'

const columns = [
  { key: 'reference', label: 'Quotation Reference' },
  { key: 'rfqReference', label: 'RFQ Reference' },
  { key: 'supplierName', label: 'Supplier' },
  { key: 'submittedDate', label: 'Submitted Date' },
  { key: 'totalAmount', label: 'Total Amount' },
  { key: 'status', label: 'Status' },
]

function SupplierOffers(props) {
  return (
    <ManagementPage
      {...props}
      title="Supplier Offers"
      description="Monitor submitted supplier quotations."
      singular="Quotation"
      columns={columns}
      fields={columns}
      canManage={false}
    />
  )
}

export default SupplierOffers
