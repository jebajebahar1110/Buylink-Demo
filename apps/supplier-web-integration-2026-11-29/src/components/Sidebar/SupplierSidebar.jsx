
import './SupplierSidebar.css';

const menuItems = [
  { id: 'Dashboard', key: 'dashboard' },
  { id: 'Supplier Profile', key: 'profile' },
  { id: 'Product Management', key: 'products' },
  { id: 'Price Management', key: 'prices' },
  { id: 'Availability Management', key: 'availability' },
  { id: 'Quotation Requests', key: 'quotations' },
  { id: 'Purchase Orders', key: 'orders' },
  { id: 'Delivery Management', key: 'deliveries' },
  { id: 'Payment Status', key: 'payments' },
  { id: 'Reports & Analytics', key: 'reports' },
  { id: 'Notifications', key: 'notifications' },
];

const sidebarTranslations = {
  en: {
    notifications:'Notifications',
    dashboard: 'Dashboard',
    profile: 'Supplier Profile',
    products: 'Product Management',
    prices: 'Price Management',
    availability: 'Availability Management',
    quotations: 'Quotation Requests',
    orders: 'Purchase Orders',
    deliveries: 'Delivery Management',
    payments: 'Payment Status',
    reports: 'Reports & Analytics',
  },

  ta: {
    notifications:'அறிவிப்புகள்',
    dashboard: 'டாஷ்போர்டு',
    profile: 'வழங்குநர் சுயவிவரம்',
    products: 'பொருள் மேலாண்மை',
    prices: 'விலை மேலாண்மை',
    availability: 'கையிருப்பு மேலாண்மை',
    quotations: 'விலைப்புள்ளி கோரிக்கைகள்',
    orders: 'கொள்முதல் ஆணைகள்',
    deliveries: 'விநியோக மேலாண்மை',
    payments: 'கட்டண நிலை',
    reports: 'அறிக்கைகள் மற்றும் பகுப்பாய்வு',
  },

  si: {
    notifications:'දැනුම්දීම්',
    dashboard: 'උපකරණ පුවරුව',
    profile: 'සැපයුම්කරු පැතිකඩ',
    products: 'නිෂ්පාදන කළමනාකරණය',
    prices: 'මිල කළමනාකරණය',
    availability: 'තොග කළමනාකරණය',
    quotations: 'මිල ගණන් ඉල්ලීම්',
    orders: 'මිලදී ගැනීමේ ඇණවුම්',
    deliveries: 'බෙදාහැරීම් කළමනාකරණය',
    payments: 'ගෙවීම් තත්ත්වය',
    reports: 'වාර්තා සහ විශ්ලේෂණ',
  },
};

function SupplierSidebar({
  activePage = 'Dashboard',
  onNavigate,
  language = 'en',
}) {
  const t =
    sidebarTranslations[language] ||
    sidebarTranslations.en;

  return (
    <aside className="supplier-sidebar">
      <div className="sidebar-brand">
        <img
          src="/buylink-logo.jpg"
          alt="BuyLink Logo"
          className="sidebar-brand-logo"
        />

      </div>

      <nav
        className="sidebar-navigation"
        aria-label="Supplier navigation"
      >
        {menuItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`sidebar-menu-item ${
              activePage === item.id ? 'active' : ''
            }`}
            onClick={() => onNavigate?.(item.id)}
            aria-current={
              activePage === item.id ? 'page' : undefined
            }
          >
            {t[item.key]}
          </button>
        ))}
      </nav>
    </aside>
  );
}

export default SupplierSidebar;
