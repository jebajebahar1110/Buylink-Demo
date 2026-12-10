
import SupplierSidebar from '../components/Sidebar/SupplierSidebar';
import './SupplierLayout.css';

function SupplierLayout({
  supplier,
  activePage,
  onNavigate,
  onLogout,
  language,
  onLanguageChange,
  children,
}) {
  return (
    <div className="supplier-app-layout">
     <SupplierSidebar
       activePage={activePage}
       onNavigate={onNavigate}
       language={language}
     />

      <div className="supplier-main-area">
        <header className="supplier-top-header">
          <div className="supplier-header-brand">

      </div>

          <div className="supplier-header-actions">
            {/* Language Selector */}
            <select
              className="supplier-language-select"
              aria-label="Select language"
              value={language}
              onChange={(event) =>
                onLanguageChange(event.target.value)
              }
            >
              <option value="en">🌐 English</option>
              <option value="ta">தமிழ்</option>
              <option value="si">සිංහල</option>
            </select>

            <span className="supplier-header-user">
              {supplier?.name || 'Supplier'}
            </span>

            <button
              type="button"
              className="supplier-logout-button"
              onClick={onLogout}
            >
              Logout
            </button>
          </div>
        </header>

        <main className="supplier-page-content">
          {children}
        </main>
      </div>
    </div>
  );
}

export default SupplierLayout;
