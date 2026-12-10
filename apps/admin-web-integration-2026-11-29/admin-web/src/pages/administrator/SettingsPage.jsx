function SettingsPage({
  settings = null,
  loadError = '',
}) {
  const sections = [
    {
      title: 'Association Settings',
      description: 'General association configuration.',
      values: [
        ['Association Name', settings?.associationName],
        ['Registration Number', settings?.registrationNumber],
        ['Contact Email', settings?.email],
        ['Contact Number', settings?.phone],
      ],
    },
    {
      title: 'Purchasing Configuration',
      description: 'Approved cooperative purchasing policies.',
      values: [
        ['Currency', settings?.currency],
        ['Purchasing Cycle Policy', settings?.cyclePolicy],
        ['Minimum Order Policy', settings?.moqPolicy],
      ],
    },
    {
      title: 'Financial Policies',
      description: 'Approved financial rules and advance requirements.',
      values: [
        [
          'Shop Advance Percentage',
          settings?.shopAdvanceRate == null
            ? undefined
            : `${settings.shopAdvanceRate}%`,
        ],
        ['Advance Calculation Base', settings?.advanceCalculationBase],
        ['Supplier Advance Policy', settings?.supplierAdvancePolicy],
      ],
    },
    {
      title: 'Security and Governance',
      description: 'Account security and system accountability.',
      values: [
        ['Authentication Policy', settings?.authenticationPolicy],
        ['Password Policy', settings?.passwordPolicy],
        ['Audit Retention Policy', settings?.auditRetentionPolicy],
      ],
    },
  ]

  return (
    <div className="management-page">

      <div className="management-heading">
        <div>
          <h1>System Settings</h1>
          <p>
            Review approved association policies
            and system configuration.
          </p>
        </div>
      </div>

      {loadError && (
        <div className="form-error" role="alert">
          {loadError}
        </div>
      )}

      <div className="settings-grid">
        {sections.map(section => (
          <section
            className="management-card settings-section"
            key={section.title}
          >
            <h2>{section.title}</h2>
            <p>{section.description}</p>

            <div className="settings-values">
              {section.values.map(([label, value]) => (
                <div className="settings-row" key={label}>
                  <span>{label}</span>
                  <strong>{value ?? 'Not available'}</strong>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="finance-security-note">
        Configuration values are supplied by the backend.
        Policy editing requires approved permissions
        and a confirmed configuration API.
      </div>

    </div>
  )
}

export default SettingsPage
