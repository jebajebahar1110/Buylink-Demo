import WorkflowForm from '../../components/common/WorkflowForm'

function DeliveryRecording({
  orderItems = [],
  onRecord,
}) {
  const eligibleItems = orderItems.filter(
    item => item.eligibleForDelivery === true
  )

  return (
    <WorkflowForm
      title="Record Supplier Delivery"
      description="Record received quantities against an eligible purchase order item."
      buttonLabel="+ Record Delivery"
      fields={[
        {
          key: 'orderItemId',
          label: 'Purchase Order Item',
          type: 'select',
          required: true,
          options: eligibleItems.map(item => ({
            value: item.id,
            label: `${item.poReference || ''} - ${item.productName || ''}`,
          })),
        },
        {
          key: 'receivedDate',
          label: 'Received Date',
          type: 'date',
          required: true,
        },
        {
          key: 'receivedQuantity',
          label: 'Received Quantity',
          type: 'number',
          min: 0,
          step: 'any',
          required: true,
        },
        {
          key: 'deliveryReference',
          label: 'Delivery Note Reference',
          required: true,
        },
        {
          key: 'remarks',
          label: 'Delivery Remarks',
          type: 'textarea',
        },
      ]}
      validate={values => {
        const item = eligibleItems.find(
          record => String(record.id) === values.orderItemId
        )

        if (!item) {
          return 'Select an eligible purchase order item.'
        }

        const quantity = Number(values.receivedQuantity)

        if (!Number.isFinite(quantity) || quantity < 0) {
          return 'Enter a valid received quantity.'
        }

        const maximum = Number(item.maximumReceivableQuantity)

        if (
          item.maximumReceivableQuantity == null ||
          item.maximumReceivableQuantity === '' ||
          !Number.isFinite(maximum) ||
          maximum < 0
        ) {
          return 'The authorised receiving limit is unavailable.'
        }

        if (quantity > maximum) {
          return 'Received quantity exceeds the authorised limit. Review the discrepancy.'
        }

        const today = new Date()
        today.setHours(23, 59, 59, 999)

        if (
          new Date(`${values.receivedDate}T00:00:00`) > today
        ) {
          return 'Received date cannot be in the future.'
        }

        return ''
      }}
      onSubmit={onRecord}
    />
  )
}

export default DeliveryRecording
