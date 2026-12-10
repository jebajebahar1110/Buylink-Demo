import WorkflowForm from '../../components/common/WorkflowForm'

function RfqInvitationManagement({
  rfqs = [],
  suppliers = [],
  onInvite,
}) {
  const eligibleRfqs = rfqs.filter(item =>
    Array.isArray(item.allowedActions) &&
    item.allowedActions.includes('invite')
  )

  const approvedSuppliers = suppliers.filter(
    item => item.approved === true
  )

  return (
    <WorkflowForm
      title="Manage RFQ Invitations"
      description="Invite an eligible approved supplier to an authorised RFQ."
      buttonLabel="+ Invite Supplier"
      fields={[
        {
          key: 'rfqId',
          label: 'RFQ Reference',
          type: 'select',
          required: true,
          options: eligibleRfqs.map(item => ({
            value: item.id,
            label: item.reference || String(item.id),
          })),
        },
        {
          key: 'supplierId',
          label: 'Approved Supplier',
          type: 'select',
          required: true,
          options: approvedSuppliers.map(item => ({
            value: item.id,
            label: item.name,
          })),
        },
        {
          key: 'remarks',
          label: 'Invitation Remarks',
          type: 'textarea',
        },
      ]}
      validate={values => {
        const rfq = eligibleRfqs.find(
          item => String(item.id) === values.rfqId
        )

        const supplier = approvedSuppliers.find(
          item => String(item.id) === values.supplierId
        )

        if (!rfq || !supplier) {
          return 'Select an eligible RFQ and approved supplier.'
        }

        if (!Array.isArray(rfq.invitedSupplierIds)) {
          return 'Existing invitation information is unavailable.'
        }

        if (rfq.invitedSupplierIds.some(
          id => String(id) === values.supplierId
        )) {
          return 'This supplier has already been invited.'
        }

        return ''
      }}
      onSubmit={onInvite}
    />
  )
}

export default RfqInvitationManagement
