/**
 * 01_Schema.gs — Column contracts for every sheet.
 * Column ORDER here is the EXACT order of columns in Google Sheets.
 * No FK validation on archive sheets (readonly: true).
 */

/* Column descriptor helpers */
function col(name, type, opts) {
  opts = opts || {};
  return Object.assign({ name: name, type: type }, opts);
}
var T = { STR:'s', NUM:'n', DATE:'d', BOOL:'b', ENUM:'e' };

var SCHEMA = {

  SKU_MASTER: { pk:'sku_code', cols:[
    col('sku_code','s',{req:true,uniq:true}),
    col('item_name','s',{req:true}),
    col('brand','s',{req:true}),
    col('category','s',{def:''}),
    col('packaging','s',{def:''}),
    col('volume_ml','n',{def:0}),
    col('case_pack','n',{def:0}),
    col('mrp','n',{def:0}),
    col('gst_percent','n',{def:5}),
    col('hsn_code','s',{def:''}),
    col('status','s',{def:'ACTIVE'})
  ]},

  OUTLET_MASTER: { pk:'outlet_id', cols:[
    col('outlet_id','s',{req:true,uniq:true}),
    col('outlet_name','s',{req:true}),
    col('area','s',{def:''}),
    col('beat','s',{def:''}),
    col('outlet_type','s',{def:''}),
    col('mobile','s',{def:''}),
    col('gstn','s',{def:''}),
    col('city','s',{def:'Pimpri-Chinchwad'}),
    col('state','s',{def:'Maharashtra'}),
    col('lat','n',{def:0}),
    col('lng','n',{def:0}),
    col('pincode','s',{def:''}),
    col('credit_limit','n',{def:0}),
    col('active','b',{def:true})
  ]},

  STD_RATES: { pk:'rate_id', cols:[
    col('rate_id','s',{req:true,uniq:true}),
    col('sku_code','s',{req:true}),
    col('outlet_id','s',{def:'DEFAULT'}),
    col('daybook_name','s',{def:''}),
    col('std_rate_net','n',{req:true}),
    col('gst_pct','n',{req:true}),
    col('std_rate_incl','n',{req:true}),
    col('effective_from','d',{req:true}),
    col('active','b',{def:true}),
    col('source','s',{def:'DAYBOOK'})
  ]},

  DAYBOOK_MAP: { pk:'map_id', cols:[
    col('map_id','s',{req:true,uniq:true}),
    col('daybook_name','s',{req:true}),
    col('sku_code','s',{req:true})
  ]},

  SALES: { pk:'bill_no', cols:[
    col('bill_no','s',{req:true,uniq:true}),
    col('bill_date','d',{req:true}),
    col('outlet_id','s',{req:true}),
    col('outlet_name','s',{def:''}),
    col('vehicle','s',{def:''}),
    col('taxable_amount','n',{req:true}),
    col('gst_5_amount','n',{def:0}),
    col('gst_12_amount','n',{def:0}),
    col('gst_40_amount','n',{def:0}),
    col('total_gst_amount','n',{req:true}),
    col('round_off','n',{def:0}),
    col('grand_total','n',{req:true}),
    col('payment_mode','s',{def:'CREDIT'}),
    col('amount_received','n',{def:0}),
    col('balance_due','n',{def:0}),
    col('has_free_items','b',{def:false}),
    col('status','s',{def:'POSTED'}),
    col('notes','s',{def:''}),
    col('created_by','s',{def:''}),
    col('created_at','d',{req:true})
  ]},

  SALE_ITEMS: { pk:'line_id', cols:[
    col('line_id','s',{req:true,uniq:true}),
    col('bill_no','s',{req:true}),
    col('sku_code','s',{req:true}),
    col('item_name','s',{def:''}),
    col('qty_cases','n',{req:true}),
    col('free_cases','n',{def:0}),
    col('std_rate_incl','n',{req:true}),
    col('net_rate','n',{req:true}),
    col('gst_pct','n',{req:true}),
    col('taxable_amount','n',{req:true}),
    col('cgst_pct','n',{req:true}),
    col('sgst_pct','n',{req:true}),
    col('cgst_amount','n',{req:true}),
    col('sgst_amount','n',{req:true}),
    col('line_gst_total','n',{req:true}),
    col('line_total','n',{req:true}),
    col('free_gst_taxable','n',{def:0}),
    col('free_cgst_amount','n',{def:0}),
    col('free_sgst_amount','n',{def:0})
  ]},

  SALES_ARCHIVE: { pk:'bill_no', readonly:true, cols:[
    col('bill_no','s',{req:true,uniq:true}),
    col('bill_date','d',{req:true}),
    col('customer_name','s',{req:true}),
    col('outlet_id','s',{def:''}),
    col('total_net','n',{def:0}),
    col('gst_5_amount','n',{def:0}),
    col('gst_12_amount','n',{def:0}),
    col('gst_40_amount','n',{def:0}),
    col('total_gst','n',{def:0}),
    col('grand_total','n',{req:true}),
    col('source','s',{def:'DAYBOOK'})
  ]},

  SALE_ITEMS_ARCHIVE: { pk:'line_id', readonly:true, cols:[
    col('line_id','s',{req:true,uniq:true}),
    col('bill_no','s',{req:true}),
    col('daybook_name','s',{req:true}),
    col('sku_code','s',{def:''}),
    col('qty_str','s',{def:''}),
    col('qty_cases','n',{def:0}),
    col('net_rate','n',{req:true}),
    col('line_net','n',{req:true}),
    col('gst_pct','n',{def:0})
  ]},

  PURCHASES: { pk:'po_no', cols:[
    col('po_no','s',{req:true,uniq:true}),
    col('po_date','d',{req:true}),
    col('supplier_name','s',{req:true}),
    col('invoice_no','s',{def:''}),
    col('warehouse','s',{def:'Godown A'}),
    col('taxable_amount','n',{req:true}),
    col('gst_amount','n',{req:true}),
    col('total_amount','n',{req:true}),
    col('status','s',{def:'POSTED'}),
    col('created_by','s',{def:''}),
    col('created_at','d',{req:true})
  ]},

  PURCHASE_ITEMS: { pk:'line_id', cols:[
    col('line_id','s',{req:true,uniq:true}),
    col('po_no','s',{req:true}),
    col('sku_code','s',{req:true}),
    col('item_name','s',{def:''}),
    col('qty_cases','n',{req:true}),
    col('free_cases','n',{def:0}),
    col('rate_case','n',{req:true}),
    col('taxable_amount','n',{req:true}),
    col('gst_pct','n',{req:true}),
    col('gst_amount','n',{req:true}),
    col('line_total','n',{req:true})
  ]},

  PAYMENTS: { pk:'payment_id', cols:[
    col('payment_id','s',{req:true,uniq:true}),
    col('payment_date','d',{req:true}),
    col('outlet_id','s',{req:true}),
    col('outlet_name','s',{def:''}),
    col('bill_no','s',{def:''}),
    col('amount','n',{req:true}),
    col('mode','s',{req:true}),
    col('reference','s',{def:''}),
    col('collected_by','s',{def:''}),
    col('vehicle','s',{def:''}),
    col('notes','s',{def:''})
  ]},

  STOCK_LEDGER: { pk:'ledger_id', cols:[
    col('ledger_id','s',{req:true,uniq:true}),
    col('txn_date','d',{req:true}),
    col('sku_code','s',{req:true}),
    col('item_name','s',{def:''}),
    col('movement_type','s',{req:true}),
    col('location','s',{req:true}),
    col('qty_cases','n',{req:true}),
    col('ref_doc','s',{def:''})
  ]},

  AUDIT_LOG: { pk:'audit_id', cols:[
    col('audit_id','s',{req:true}),
    col('ts','d',{req:true}),
    col('user','s',{def:''}),
    col('action','s',{req:true}),
    col('entity','s',{req:true}),
    col('entity_id','s',{req:true}),
    col('detail','s',{def:''})
  ]}
};

/** Returns column-name array for a schema key */
function schemaCols(key) {
  return SCHEMA[key].cols.map(function(c){ return c.name; });
}
