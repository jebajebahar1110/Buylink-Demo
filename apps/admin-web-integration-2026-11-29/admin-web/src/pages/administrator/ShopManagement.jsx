
import ManagementPage from '../../components/common/ManagementPage'

const columns = [
  { key: 'code', label: 'Shop Code' },
  { key: 'name', label: 'Shop Name' },
  { key: 'areaName', label: 'Area' },
  { key: 'address', label: 'Address' },
  { key: 'status', label: 'Status' },
]

function ShopManagement({
  records = [],
  areas = [],
  onSave,
  canManage = false,
  loading = false,
  loadError = '',
  onRefresh,
  refreshSignal = 0,
}) {
  const fields = [
    {
      key: 'code',
      label: 'Shop Code',
      required: true,
    },
    {
      key: 'name',
      label: 'Shop Name',
      required: true,
    },
    {
      key: 'areaId',
      label: 'Area',
      displayKey: 'areaName',
      type: 'select',
      required: true,
      options: areas
        .filter(item => item.status === 'ACTIVE')
        .map(item => ({
          value: item.id,
          label: item.name,
        })),
    },
    {
      key: 'address',
      label: 'Shop Address',
      type: 'textarea',
      required: true,
    },
    {
      key: 'email',
      label: 'Email Address',
      type: 'email',
    },
    {
      key: 'phone',
      label: 'Contact Number',
      type: 'tel',
    },
  ]

  return (
    <ManagementPage
      title="Shop Management"
      description="Manage registered shops and their assigned association areas."
      singular="Shop"
      columns={columns}
      fields={fields}
      records={records}
      onSave={onSave}
      canManage={canManage}
      loading={loading}
      loadError={loadError}
      onRefresh={onRefresh}
      refreshSignal={refreshSignal}
    />
  )
}

export default ShopManagement
