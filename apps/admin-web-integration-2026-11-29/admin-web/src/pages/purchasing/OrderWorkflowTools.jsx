import WorkflowForm from '../../components/common/WorkflowForm'

export function PurchaseOrderCreation({
  selections = [],
  onCreate,
}) {
  const eligibleSelections = selections.filter(
    item => item.eligibleForPurchaseOrder === true
  )

  return (
    <WorkflowForm
      title="Create Master Purchase Order"
      description="Prepare a master purchase order from an eligible supplier selection."
      buttonLabel="+ Create Purchase Order"
      fields={[
        {
          key: 'selectionId',
          label: 'Supplier Selection',
          type: 'select',
          required: true,
          options: eligibleSelections.map(item => ({
            value: item.id,
            label: `${item.reference || ''} - ${item.supplierName || ''}`,
          })),
        },
        {
          key: 'deliveryDate',
          label: 'Expected Delivery Date',
          type: 'date',
          required: true,
        },
        {
          key: 'deliveryAddress',
          label: 'Delivery Address',
          required: true,
        },
        {
          key: 'notes',
          label: 'Purchase Order Notes',
          type: 'textarea',
        },
      ]}
      validate={values => {
        const selection = eligibleSelections.find(
          item => String(item.id) === values.selectionId
        )

        if (!selection) {
          return 'Select an eligible supplier selection.'
        }

        const today = new Date()
        today.setHours(0, 0, 0, 0)

        if (
          new Date(`${values.deliveryDate}T00:00:00`) < today
        ) {
          return 'Expected delivery date cannot be in the past.'
        }

        return ''
      }}
      onSubmit={onCreate}
    />
  )
}

export function DiscrepancyCreation({
  deliveryItems = [],
  onCreate,
}) {
  const eligibleItems = deliveryItems.filter(
    item => item.eligibleForDiscrepancy === true
  )

  return (
    <WorkflowForm
      title="Report Delivery Discrepancy"
      description="Record an issue against a received purchase order item."
      buttonLabel="+ Report Discrepancy"
      fields={[
        {
          key: 'deliveryItemId',
          label: 'Delivery Item',
          type: 'select',
          required: true,
          options: eligibleItems.map(item => ({
            value: item.id,
            label: `${item.poReference || ''} - ${item.productName || ''}`,
          })),
        },
        {
          key: 'issueType',
          label: 'Discrepancy Type',
          type: 'select',
          required: true,
          options: [
            {
              value: 'shortage',
              label: 'Quantity Shortage',
            },
            {
              value: 'damage',
              label: 'Damaged Products',
            },
            {
              value: 'incorrect_product',
              label: 'Incorrect Product',
            },
            {
              value: 'excess_quantity',
              label: 'Excess Quantity',
            },
            {
              value: 'other',
              label: 'Other Issue',
            },
          ],
        },
        {
          key: 'affectedQuantity',
          label: 'Affected Quantity',
          type: 'number',
          min: 0.000001,
          step: 'any',
          required: true,
        },
        {
          key: 'reportedDate',
          label: 'Reported Date',
          type: 'date',
          required: true,
        },
        {
          key: 'description',
          label: 'Issue Description',
          type: 'textarea',
          required: true,
        },
      ]}
      validate={values => {
        const item = eligibleItems.find(
          record => String(record.id) === values.deliveryItemId
        )

        if (!item) {
          return 'Select an eligible delivery item.'
        }

        const quantity = Number(values.affectedQuantity)

        if (!Number.isFinite(quantity) || quantity <= 0) {
          return 'Affected quantity must be greater than zero.'
        }

        if (
          item.maximumReportableQuantity == null ||
          !Number.isFinite(Number(item.maximumReportableQuantity))
        ) {
          return 'The reportable quantity limit is unavailable.'
        }

        if (quantity > Number(item.maximumReportableQuantity)) {
          return 'Affected quantity exceeds the permitted quantity.'
        }

        const today = new Date()
        today.setHours(23, 59, 59, 999)

        if (
          new Date(`${values.reportedDate}T00:00:00`) > today
        ) {
          return 'Reported date cannot be in the future.'
        }

        return ''
      }}
      onSubmit={onCreate}
    />
  )
}
