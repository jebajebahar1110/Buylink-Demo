export const roles = {
    administrator: 'Association Administrator',
    purchasing: 'Purchasing Officer',
    finance: 'Finance Officer',
    committee: 'Committee Member',
  }
  
  const allRoles = Object.keys(roles)
  
  export const modules = [
  {
    path: '/categories',
    title: 'Category Management',
    icon: 'C',
    group: 'MANAGEMENT',
    roles: ['administrator'],
  },
  {
    path: '/supplier-applications',
    title: 'Supplier Applications',
    icon: 'S',
    group: 'MANAGEMENT',
    roles: ['administrator'],
  },
  {
    path: '/supplier-offers',
    title: 'Supplier Offers',
    icon: 'Q',
    group: 'PURCHASING',
    roles: ['administrator', 'purchasing', 'committee'],
  },

    {
      path: '/dashboard',
      title: 'Dashboard',
      icon: '▦',
      group: 'MAIN MENU',
      roles: allRoles,
    },
    {
      path: '/association',
      title: 'Association Profile',
      icon: '▣',
      group: 'MANAGEMENT',
      roles: ['administrator'],
    },
    {
      path: '/areas',
      title: 'Area Management',
      icon: '◎',
      group: 'MANAGEMENT',
      roles: ['administrator'],
    },
    {
      path: '/shops',
      title: 'Shop Management',
      icon: '▣',
      group: 'MANAGEMENT',
      roles: ['administrator'],
    },
    {
      path: '/users',
      title: 'User Management',
      icon: '♙',
      group: 'MANAGEMENT',
      roles: ['administrator', 'committee'],
    },
    {
      path: '/roles',
      title: 'Roles & Permissions',
      icon: '◇',
      group: 'MANAGEMENT',
      roles: ['administrator'],
    },
    {
      path: '/product-approvals',
      title: 'Product Approvals',
      icon: '✓',
      group: 'MANAGEMENT',
      roles: ['administrator'],
    },
    {
      path: '/products',
      title: 'Product Management',
      icon: '▤',
      group: 'MANAGEMENT',
      roles: allRoles,
    },
    {
      path: '/suppliers',
      title: 'Supplier Management',
      icon: '▧',
      group: 'MANAGEMENT',
      roles: allRoles,
    },
    {
      path: '/cycles',
      title: 'Purchasing Cycles',
      icon: '◷',
      group: 'PURCHASING',
      roles: allRoles,
    },
    {
      path: '/requests',
      title: 'Purchase Requests',
      icon: '▤',
      group: 'PURCHASING',
      roles: allRoles,
    },
    {
      path: '/consolidation',
      title: 'Demand Consolidation',
      icon: '▦',
      group: 'PURCHASING',
      roles: allRoles,
    },
    {
      path: '/rfq',
      title: 'RFQ Management',
      icon: '▤',
      group: 'PURCHASING',
      roles: allRoles,
    },
    {
      path: '/quotations',
      title: 'Quotations',
      icon: '◇',
      group: 'PURCHASING',
      roles: ['administrator', 'purchasing', 'committee'],
    },
    {
      path: '/selection',
      title: 'Supplier Selection',
      icon: '✓',
      group: 'PURCHASING',
      roles: ['purchasing', 'finance', 'committee'],
    },
    {
      path: '/orders',
      title: 'Purchase Orders',
      icon: '▣',
      group: 'PURCHASING',
      roles: allRoles,
    },
    {
      path: '/allocations',
      title: 'Shop Allocations',
      icon: '▦',
      group: 'PURCHASING',
      roles: ['purchasing'],
    },
    {
      path: '/deliveries',
      title: 'Delivery Monitoring',
      icon: '▰',
      group: 'OPERATIONS',
      roles: allRoles,
    },
    {
      path: '/discrepancies',
      title: 'Discrepancies',
      icon: '!',
      group: 'OPERATIONS',
      roles: allRoles,
    },
    {
      path: '/shop-advances',
      title: 'Shop Advances',
      icon: 'Rs',
      group: 'FINANCE',
      roles: ['finance'],
    },
    {
      path: '/supplier-advances',
      title: 'Supplier Advances',
      icon: 'Rs',
      group: 'FINANCE',
      roles: ['finance'],
    },
    {
      path: '/invoices',
      title: 'Supplier Invoices',
      icon: '▤',
      group: 'FINANCE',
      roles: ['purchasing', 'finance', 'committee'],
    },
    {
      path: '/adjustments',
      title: 'Financial Adjustments',
      icon: 'Rs',
      group: 'FINANCE',
      roles: ['finance'],
    },
    {
      path: '/payments',
      title: 'Supplier Payments',
      icon: 'Rs',
      group: 'FINANCE',
      roles: ['purchasing', 'finance', 'committee'],
    },
    {
      path: '/purchasing-analytics',
      title: 'Purchasing Analytics',
      icon: '▥',
      group: 'ANALYTICS',
      roles: ['committee'],
    },
    {
      path: '/demand-analysis',
      title: 'Demand Analysis',
      icon: '▦',
      group: 'ANALYTICS',
      roles: ['committee'],
    },
    {
      path: '/supplier-performance',
      title: 'Supplier Performance',
      icon: '◇',
      group: 'ANALYTICS',
      roles: ['committee'],
    },
    {
      path: '/savings',
      title: 'Savings Reports',
      icon: 'Rs',
      group: 'ANALYTICS',
      roles: ['committee'],
    },
    {
      path: '/reports',
      title: 'Reports & Analytics',
      icon: '▥',
      group: 'INSIGHTS',
      roles: allRoles,
    },
    {
      path: '/audit',
      title: 'Audit Logs',
      icon: '▤',
      group: 'INSIGHTS',
      roles: ['administrator', 'committee'],
    },
    {
      path: '/settings',
      title: 'Association Settings',
      icon: '⚙',
      group: 'SETTINGS',
      roles: ['administrator'],
    },
    {
      path: '/profile',
      title: 'My Profile',
      icon: '♙',
      group: 'ACCOUNT',
      roles: allRoles,
    },
  ]
  
  function getUnsortedModules(role) {
    return modules.filter((module) =>
      module.roles.includes(role)
    )
  }
  
  export function canAccess(role, path) {
  return modules.some(
    module =>
      module.path === path &&
      module.roles.includes(role)
  )
}
  
  export function canManageModule(role, path) {
    if (role === 'administrator') {
      return [
        '/association',
        '/areas',
        '/shops',
        '/users',
        '/products',
      '/categories',
      '/supplier-applications',
        '/suppliers',
      ].includes(path)
    }
  
    if (role === 'purchasing') {
      return [
        '/cycles',
        '/requests',
        '/consolidation',
        '/rfq',
        '/selection',
        '/orders',
        '/allocations',
        '/discrepancies',
      ].includes(path)
    }
  
    if (role === 'finance') {
      return [
        '/shop-advances',
        '/supplier-advances',
        '/invoices',
        '/adjustments',
        '/payments',
      ].includes(path)
    }
  
    return false
  }


// BuyLink Navigation Priority

export function getModules(role) {
  const allowed = getUnsortedModules(role)

  const priorities = {
    administrator: [
      '/dashboard',
      '/association',
      '/areas',
      '/shops',
      '/users',
      '/roles',
      '/categories',
      '/product-approvals',
      '/products',
      '/supplier-applications',
      '/suppliers',
      '/cycles',
      '/requests',
      '/consolidation',
      '/rfq',
      '/quotations',
      '/orders',
      '/deliveries',
      '/discrepancies',
      '/reports',
      '/audit',
      '/settings',
      '/profile',
    ],

    purchasing: [
      '/dashboard',
      '/cycles',
      '/requests',
      '/consolidation',
      '/rfq',
      '/quotations',
      '/selection',
      '/orders',
      '/allocations',
      '/deliveries',
      '/discrepancies',
      '/products',
      '/suppliers',
      '/invoices',
      '/payments',
      '/reports',
      '/profile',
    ],

    finance: [
      '/dashboard',
      '/shop-advances',
      '/supplier-advances',
      '/invoices',
      '/adjustments',
      '/payments',
      '/reports',
      '/orders',
      '/deliveries',
      '/discrepancies',
      '/cycles',
      '/requests',
      '/consolidation',
      '/rfq',
      '/selection',
      '/products',
      '/suppliers',
      '/profile',
    ],

    committee: [
      '/dashboard',
      '/purchasing-analytics',
      '/demand-analysis',
      '/supplier-performance',
      '/savings',
      '/reports',
      '/cycles',
      '/requests',
      '/consolidation',
      '/rfq',
      '/quotations',
      '/selection',
      '/orders',
      '/deliveries',
      '/discrepancies',
      '/invoices',
      '/payments',
      '/users',
      '/products',
      '/suppliers',
      '/audit',
      '/profile',
    ],
  }

  const order = priorities[role] || ['/dashboard']

  const getPriority = path => {
    const index = order.indexOf(path)
    return index === -1 ? 999 : index
  }

  return [...allowed]
    .filter(item => item.path !== '/supplier-offers')
    .sort((a, b) =>
      getPriority(a.path) - getPriority(b.path)
    )
}


