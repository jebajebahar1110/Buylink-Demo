import ManagementPage from '../../components/common/ManagementPage'
import WorkflowForm from '../../components/common/WorkflowForm'

const columns = [
  { key: 'supplierCode', label: 'Supplier Code' },
  { key: 'name', label: 'Supplier Name' },
  { key: 'registrationNumber', label: 'Registration No.' },
  { key: 'contactPerson', label: 'Contact Person' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Contact Number' },
  { key: 'status', label: 'Status' },
]

const fields = [
  ...columns,
  { key: 'address', label: 'Business Address' },
]

const createFields = [
  { key: 'supplierCode', label: 'Supplier Code', required: true },
  { key: 'name', label: 'Supplier Name', required: true },
  { key: 'registrationNumber', label: 'Registration No.' },
  { key: 'email', label: 'Organization Email', type: 'email', required: true },
  { key: 'phone', label: 'Contact Number', type: 'tel', required: true },
  { key: 'address', label: 'Business Address', type: 'textarea' },
  { key: 'contactPerson', label: 'Primary Contact Name', required: true },
  { key: 'userEmail', label: 'Portal Login Email', type: 'email' },
  { key: 'password', label: 'Initial Password', type: 'password', required: true },
]

function SupplierManagement({
  records = [],
  canCreate = false,
  onCreate,
  ...props
}) {
  return (
    <div className="management-page">
      <ManagementPage
        {...props}
        records={records}
        title="Supplier Management"
        description="Review registered suppliers and business information."
        singular="Supplier"
        columns={columns}
        fields={fields}
        canManage={false}
      />

      {canCreate && onCreate && (
        <WorkflowForm
          title="Create Supplier Account"
          description="Onboard a supplier organization and create its active supplier portal account."
          buttonLabel="+ Add Supplier"
          fields={createFields}
          validate={values =>
            values.password?.length >= 8
              ? ''
              : 'Initial password requires at least 8 characters.'
          }
          onSubmit={onCreate}
        />
      )}

    </div>
  )
}

export default SupplierManagement
