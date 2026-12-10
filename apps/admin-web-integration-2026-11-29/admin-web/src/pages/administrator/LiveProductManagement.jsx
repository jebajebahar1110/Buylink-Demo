import ManagementPage from '../../components/common/ManagementPage'
import WorkflowForm from '../../components/common/WorkflowForm'

const columns = [
  { key: 'code', label: 'Product Code' },
  { key: 'name', label: 'Product Name' },
  { key: 'categoryName', label: 'Category' },
  { key: 'brand', label: 'Brand' },
  { key: 'size', label: 'Size' },
  { key: 'packaging', label: 'Packaging' },
  { key: 'unit', label: 'Unit' },
  { key: 'status', label: 'Status' },
]

function activeOptions(records) {
  return records
    .filter(item => item.status === 'ACTIVE')
    .map(item => ({
      value: item.id,
      label: item.name,
    }))
}

function LiveProductManagement({
  records = [],
  categories = [],
  brands = [],
  units = [],
  canManage = false,
  onSave,
  onStatusChange,
  onCreateBrand,
  onCreateUnit,
  onRefresh,
  refreshSignal = 0,
}) {
  const fields = [
    {
      key: 'name',
      label: 'Product Name',
      required: true,
    },
    {
      key: 'categoryId',
      label: 'Category',
      displayKey: 'categoryName',
      type: 'select',
      options: activeOptions(categories),
      required: true,
    },
    {
      key: 'brandId',
      label: 'Brand (Optional)',
      displayKey: 'brand',
      type: 'select',
      options: activeOptions(brands),
    },
    {
      key: 'unitId',
      label: 'Unit of Measurement',
      displayKey: 'unit',
      type: 'select',
      options: activeOptions(units),
      required: true,
    },
    {
      key: 'size',
      label: 'Size or Variant',
    },
    {
      key: 'packaging',
      label: 'Packaging Description',
    },
    {
      key: 'description',
      label: 'Description',
      type: 'textarea',
    },
  ]

  const productOptions = records.map(item => ({
    value: item.id,
    label: `${item.name} (${item.status})`,
  }))

  function validateStatus(values) {
    const product = records.find(
      item => String(item.id) === String(values.productId)
    )

    if (!product) return 'Select an available product.'

    if (product.status === values.status) {
      return 'The product already has this status.'
    }

    return ''
  }

  return (
    <div className="management-page">
      <ManagementPage
        title="Product Management"
        description="Manage the central BuyLink product catalogue."
        singular="Product"
        records={records}
        columns={columns}
        fields={fields}
        canManage={canManage}
        onSave={onSave}
        onRefresh={onRefresh}
        refreshSignal={refreshSignal}
      />

      {canManage && (
        <>
          <WorkflowForm
            title="Product Status Management"
            description="Activate or deactivate catalogue products."
            buttonLabel="Manage Status"
            fields={[
              {
                key: 'productId',
                label: 'Product',
                type: 'select',
                options: productOptions,
                required: true,
              },
              {
                key: 'status',
                label: 'New Status',
                type: 'select',
                required: true,
                options: [
                  { value: 'ACTIVE', label: 'Activate' },
                  { value: 'INACTIVE', label: 'Deactivate' },
                ],
              },
            ]}
            validate={validateStatus}
            onSubmit={onStatusChange}
          />

          <ManagementPage
            title="Brand Directory"
            description="Registered catalogue brands."
            singular="Brand"
            records={brands}
            columns={[
              { key: 'code', label: 'Brand Code' },
              { key: 'name', label: 'Brand Name' },
              { key: 'status', label: 'Status' },
            ]}
            fields={[
              { key: 'code', label: 'Brand Code' },
              { key: 'name', label: 'Brand Name' },
              { key: 'description', label: 'Description' },
              { key: 'status', label: 'Status' },
            ]}
            canManage={false}
            onRefresh={onRefresh}
            refreshSignal={refreshSignal}
          />

          <WorkflowForm
            title="Create Brand"
            description="Register an approved catalogue brand."
            buttonLabel="+ Add Brand"
            fields={[
              {
                key: 'code',
                label: 'Brand Code',
                required: true,
              },
              {
                key: 'name',
                label: 'Brand Name',
                required: true,
              },
              {
                key: 'description',
                label: 'Description',
                type: 'textarea',
              },
            ]}
            onSubmit={onCreateBrand}
          />

          <ManagementPage
            title="Unit Directory"
            description="Registered units of measurement."
            singular="Unit"
            records={units}
            columns={[
              { key: 'code', label: 'Unit Code' },
              { key: 'name', label: 'Unit Name' },
              { key: 'abbreviation', label: 'Abbreviation' },
              { key: 'decimalPlaces', label: 'Decimal Places' },
              { key: 'status', label: 'Status' },
            ]}
            onRefresh={onRefresh}
            refreshSignal={refreshSignal}
            fields={[
              { key: 'code', label: 'Unit Code' },
              { key: 'name', label: 'Unit Name' },
              { key: 'abbreviation', label: 'Abbreviation' },
              { key: 'decimalPlaces', label: 'Decimal Places' },
              { key: 'status', label: 'Status' },
            ]}
            canManage={false}
          />

          <WorkflowForm
            title="Create Unit"
            description="Register a unit of measurement."
            buttonLabel="+ Add Unit"
            fields={[
              {
                key: 'code',
                label: 'Unit Code',
                required: true,
              },
              {
                key: 'name',
                label: 'Unit Name',
                required: true,
              },
              {
                key: 'abbreviation',
                label: 'Abbreviation',
                required: true,
              },
              {
                key: 'decimalPlaces',
                label: 'Decimal Places (Default: 3)',
                type: 'number',
                min: 0,
                max: 9,
                step: 1,
              },
            ]}
            onSubmit={onCreateUnit}
          />
        </>
      )}

      <div className="readonly-notice">
        Product codes are generated by the backend.
        Products are deactivated rather than permanently deleted.
      </div>
    </div>
  )
}

export default LiveProductManagement