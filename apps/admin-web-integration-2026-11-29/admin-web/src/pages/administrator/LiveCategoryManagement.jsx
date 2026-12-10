import ManagementPage from '../../components/common/ManagementPage'
import WorkflowForm from '../../components/common/WorkflowForm'

const columns = [
  { key: 'code', label: 'Category Code' },
  { key: 'name', label: 'Category Name' },
  { key: 'description', label: 'Description' },
  { key: 'status', label: 'Status' },
]

function LiveCategoryManagement({
  records = [],
  canManage = false,
  onCreate,
  onRefresh,
  refreshSignal = 0,
}) {
  const categoryOptions = records
    .filter(item => item.status === 'ACTIVE')
    .map(item => ({
      value: item.id,
      label: item.name,
    }))

  return (
    <div className="management-page">
      <ManagementPage
        title="Category Management"
        description="Manage central catalogue categories."
        singular="Category"
        records={records}
        columns={columns}
        fields={columns}
        canManage={false}
        onRefresh={onRefresh}
        refreshSignal={refreshSignal}
      />

      {canManage && (
        <WorkflowForm
          title="Create Category"
          description="Register a new product category."
          buttonLabel="+ Add Category"
          fields={[
            {
              key: 'code',
              label: 'Category Code',
              required: true,
            },
            {
              key: 'name',
              label: 'Category Name',
              required: true,
            },
            {
              key: 'description',
              label: 'Description',
              type: 'textarea',
            },
            {
              key: 'parentId',
              label: 'Parent Category (Optional)',
              type: 'select',
              options: categoryOptions,
            },
          ]}
          onSubmit={onCreate}
        />
      )}

      <div className="readonly-notice">
        Category editing and deletion are not supported
        by the current backend API.
      </div>
    </div>
  )
}

export default LiveCategoryManagement