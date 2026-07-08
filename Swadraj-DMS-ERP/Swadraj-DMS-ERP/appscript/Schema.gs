const SCHEMA = Object.freeze({
  MASTER_PRODUCTS: { sheet: 'MASTER_PRODUCTS', pk: 'SKU_ID' },
  MASTER_SUPPLIERS: { sheet: 'MASTER_SUPPLIERS', pk: 'SUPPLIER_ID' },
  MASTER_OUTLETS: { sheet: 'MASTER_OUTLETS', pk: 'OUTLET_ID' },
  MASTER_VEHICLES: { sheet: 'MASTER_VEHICLES', pk: 'VEHICLE_ID' },
  MASTER_USERS: { sheet: 'MASTER_USERS', pk: 'USER_ID' },
  PURCHASE: { sheet: 'PURCHASE', pk: 'PURCHASE_ID' },
  PURCHASE_ITEMS: { sheet: 'PURCHASE_ITEMS', pk: 'PURCHASE_ITEM_ID' },
  SALES: { sheet: 'SALES', pk: 'SALES_ID' },
  SALES_ITEMS: { sheet: 'SALES_ITEMS', pk: 'SALES_ITEM_ID' },
  PAYMENTS: { sheet: 'PAYMENTS', pk: 'PAYMENT_ID' },
  CHEQUES: { sheet: 'CHEQUES', pk: 'CHEQUE_ID' },
  STOCK_LEDGER: { sheet: 'STOCK_LEDGER', pk: 'STOCK_LEDGER_ID' },
  CUSTOMER_LEDGER: { sheet: 'CUSTOMER_LEDGER', pk: 'CUSTOMER_LEDGER_ID' },
  SUPPLIER_LEDGER: { sheet: 'SUPPLIER_LEDGER', pk: 'SUPPLIER_LEDGER_ID' },
  DAYBOOK: { sheet: 'DAYBOOK', pk: 'DAYBOOK_ID' },
  DASHBOARD: { sheet: 'DASHBOARD', pk: 'DASHBOARD_ID' },
  AUDIT: { sheet: 'AUDIT', pk: 'AUDIT_ID' },
  SETTINGS: { sheet: 'SETTINGS', pk: 'SETTING_KEY' },
  IMPORT_LOG: { sheet: 'IMPORT_LOG', pk: 'IMPORT_ID' },
  SCHEME_MASTER: { sheet: 'SCHEME_MASTER', pk: 'SCHEME_ID' },
  STANDARD_RATES: { sheet: 'STANDARD_RATES', pk: 'STANDARD_RATE_ID' },
  ARCHIVE_SALES: { sheet: 'ARCHIVE_SALES', pk: 'ARCHIVE_SALES_ID' },
  ARCHIVE_SALES_ITEMS: { sheet: 'ARCHIVE_SALES_ITEMS', pk: 'ARCHIVE_SALES_ITEM_ID' }
});

const COLUMNS = Object.freeze({
  MASTER_PRODUCTS: [
    'SKU_ID', 'SKU_CODE', 'Product Name', 'Brand', 'Category', 'Package Type', 'Net Qty',
    'Units/Case', 'MRP', 'HSN', 'GST%', 'Net Rate (Excluding Tax)', 'Landing Rate (Including Tax)',
    'Standard Sale Rate (Including Tax)', 'Status', 'Rate Source', 'Last Purchase Date',
    'Last Sale Date', 'Created On', 'Updated On'
  ],
  MASTER_SUPPLIERS: [
    'SUPPLIER_ID', 'Supplier Name', 'GSTIN', 'PAN', 'FSSAI', 'Contact Person', 'Phone', 'Email',
    'Address', 'City', 'State', 'Pincode', 'Credit Days', 'Budget Value', 'Outstanding', 'Status',
    'Created On', 'Updated On'
  ],
  MASTER_OUTLETS: [
    'OUTLET_ID', 'Outlet Code', 'Outlet Name', 'Beat', 'Route', 'Owner', 'Phone', 'GSTIN', 'Address',
    'Latitude', 'Longitude', 'Credit Limit', 'Outstanding', 'Salesman', 'Vehicle', 'Status',
    'Created On', 'Updated On'
  ],
  MASTER_VEHICLES: [
    'VEHICLE_ID', 'Vehicle No', 'Driver', 'Salesman', 'Route', 'Capacity Value', 'Status',
    'Created On', 'Updated On'
  ],
  MASTER_USERS: [
    'USER_ID', 'Name', 'Role', 'Email', 'Mobile', 'Username', 'Password Hash', 'Status',
    'Created On', 'Updated On'
  ],
  PURCHASE: [
    'PURCHASE_ID', 'Supplier ID', 'Supplier Invoice No', 'Invoice Date', 'Received Date',
    'Vehicle No', 'Gross Amount', 'GST Amount', 'CGST Amount', 'SGST Amount', 'IGST Amount',
    'Net Amount', 'Paid Amount', 'Balance Amount', 'Status', 'Created By', 'Created On', 'Updated On'
  ],
  PURCHASE_ITEMS: [
    'PURCHASE_ITEM_ID', 'PURCHASE_ID', 'SKU_ID', 'Product Name', 'Cases', 'Pieces', 'Free Cases',
    'Free Pieces', 'Landing Rate (Including Tax)', 'GST%', 'Net Rate (Excluding Tax)', 'Line Tax',
    'Line Total', 'Created On'
  ],
  SALES: [
    'SALES_ID', 'Outlet ID', 'Beat', 'Route', 'Vehicle No', 'Salesman', 'Sales Date', 'Gross Amount',
    'Discount Amount', 'Taxable Amount', 'CGST', 'SGST', 'IGST', 'Invoice Total', 'Received Amount',
    'Outstanding Amount', 'Status', 'Pricing Source', 'Created By', 'Created On', 'Updated On'
  ],
  SALES_ITEMS: [
    'SALES_ITEM_ID', 'SALES_ID', 'SKU_ID', 'Product Name', 'Cases', 'Pieces', 'Free Cases',
    'Free Pieces', 'Standard Sale Rate (Including Tax)', 'GST%', 'Net Rate (Excluding Tax)',
    'Line Tax', 'Line Total', 'Created On'
  ],
  PAYMENTS: [
    'PAYMENT_ID', 'SALES_ID', 'Outlet ID', 'Payment Date', 'Payment Mode', 'Amount', 'Reference No',
    'Bank Name', 'Cheque Status', 'Status', 'Received By', 'Created On'
  ],
  CHEQUES: [
    'CHEQUE_ID', 'SALES_ID', 'Outlet ID', 'Cheque No', 'Bank Name', 'Cheque Date', 'Amount',
    'Received Date', 'Deposited Date', 'Cleared Date', 'Status', 'Remarks'
  ],
  STOCK_LEDGER: [
    'STOCK_LEDGER_ID', 'Movement Date', 'Document Type', 'Document No', 'SKU_ID', 'Location Type',
    'Vehicle No', 'Movement Type', 'Qty Pieces', 'Unit Value', 'Value', 'Balance Pieces',
    'Reference', 'Created By', 'Created On'
  ],
  CUSTOMER_LEDGER: [
    'CUSTOMER_LEDGER_ID', 'Outlet ID', 'Document Type', 'Document No', 'Document Date', 'Debit',
    'Credit', 'Balance', 'Reference', 'Created On'
  ],
  SUPPLIER_LEDGER: [
    'SUPPLIER_LEDGER_ID', 'Supplier ID', 'Document Type', 'Document No', 'Document Date', 'Debit',
    'Credit', 'Balance', 'Reference', 'Created On'
  ],
  DAYBOOK: [
    'DAYBOOK_ID', 'Document Date', 'Document Type', 'Document No', 'Party ID', 'Cash', 'Online',
    'Cheque', 'Credit', 'Amount', 'Reference', 'Status', 'Created On'
  ],
  DASHBOARD: ['DASHBOARD_ID', 'Key', 'Value', 'Updated On'],
  AUDIT: [
    'AUDIT_ID', 'Timestamp', 'User', 'Module', 'Action', 'Document No', 'Before JSON', 'After JSON',
    'IP', 'Created On'
  ],
  SETTINGS: ['SETTING_KEY', 'VALUE', 'DESCRIPTION', 'UPDATED_ON'],
  IMPORT_LOG: [
    'IMPORT_ID', 'Import Type', 'File Name', 'Rows Read', 'Rows Inserted', 'Rows Updated',
    'Rows Skipped', 'Errors', 'Started On', 'Finished On'
  ],
  SCHEME_MASTER: [
    'SCHEME_ID', 'SKU_ID', 'Scheme Name', 'Buy Trigger (Cases)', 'Free Qty (Cases)',
    'Valid From', 'Valid To', 'Status', 'Created On', 'Updated On'
  ],
  STANDARD_RATES: [
    'STANDARD_RATE_ID', 'Outlet ID', 'SKU_ID', 'Standard Rate (Including Tax)', 'Source',
    'Effective From', 'Updated On'
  ],
  ARCHIVE_SALES: [
    'ARCHIVE_SALES_ID', 'Outlet Name Text', 'Outlet ID', 'Voucher No', 'Sales Date',
    'Taxable Amount', 'CGST', 'SGST', 'IGST', 'Invoice Total', 'Source File', 'Imported On'
  ],
  ARCHIVE_SALES_ITEMS: [
    'ARCHIVE_SALES_ITEM_ID', 'ARCHIVE_SALES_ID', 'Product Name Text', 'SKU_ID', 'Quantity',
    'Rate (Including Tax)', 'GST%', 'Line Total', 'Created On'
  ]
});
