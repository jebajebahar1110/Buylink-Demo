
import ManagementPage from '../../components/common/ManagementPage'

const columns = [
  { key: 'code', label: 'Area Code' },
  { key: 'name', label: 'Area Name' },
  { key: 'description', label: 'Description' },
  { key: 'status', label: 'Status' },
]

const fields = [
  {
    key: 'code',
    label: 'Area Code',
    required: true,
  },
  {
    key: 'name',
    label: 'Area Name',
    required: true,
  },
  {
    key: 'description',
    label: 'Description',
    required: false,
  },
]

function AreaManagement({
  records = [],
  onSave,
  canManage = false,
  loading,
  loadError,
  onRefresh,
  refreshSignal = 0,
}) {
  return (
    <ManagementPage
      title="Area Management"
      description="Manage operational areas within the association."
      singular="Area"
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

export default AreaManagement