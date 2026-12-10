import ManagementPage from '../../components/common/ManagementPage'

const columns = [
  { key: 'name', label: 'Category Name' },
  { key: 'description', label: 'Description' },
  { key: 'productCount', label: 'Products' },
  { key: 'status', label: 'Status' },
]

const fields = [
  { key: 'name', label: 'Category Name', required: true },
  { key: 'description', label: 'Description' },
]

function CategoryManagement(props) {
  return (
    <ManagementPage
      {...props}
      title="Category Management"
      description="Manage central catalogue categories."
      singular="Category"
      columns={columns}
      fields={fields}
    />
  )
}

export default CategoryManagement
