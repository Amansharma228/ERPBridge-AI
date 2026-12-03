export type Inventory = {
  sku: string;
  name: string;
  unit: string;
  supplier_code: string;
  supplier_name: string;
  supplier_city: string;
  lead_time_days: number;
  reorder_point: number;
  target_stock: number;
  on_hand: string;
  reserved: string;
  available: string;
  low_stock: boolean;
  suggested_quantity: string;
};
export type OrderLine = { sku: string; name: string; quantity: string };
export type PurchaseOrder = {
  id: string;
  supplier_code: string;
  supplier_name: string;
  status: 'DRAFT'|'APPROVED'|'REJECTED';
  created_by: string;
  created_at: string;
  reviewed_by: string|null;
  reviewed_at: string|null;
  item_count: number;
  total_units: string;
  lines?: OrderLine[];
};
export type AuditEvent = { id: string; order_id: string; action: string; actor: string; created_at: string };
export type Supplier = { code: string; name: string; city: string; lead_time_days: number };
export type DashboardData = {
  mode: 'live'|'preview';
  generated_at: string;
  inventory: Inventory[];
  orders: PurchaseOrder[];
  audit: AuditEvent[];
  suppliers: Supplier[];
};

// Realistic fictional preview based on db/seed.sql in the uploaded project.
// Never present this as a live DB connection.
const inventory: Inventory[] = [
  { sku:'FUSE-5A',name:'5 A DIN rail fuse',unit:'each',supplier_code:'SUP-ORBIT',supplier_name:'Orbit Fen Electrical',supplier_city:'Bengaluru',lead_time_days:9,reorder_point:15,target_stock:30,on_hand:'0',reserved:'0',available:'0',low_stock:true,suggested_quantity:'30'},
  { sku:'SENS-M12',name:'M12 inductive proximity sensor',unit:'each',supplier_code:'SUP-ORBIT',supplier_name:'Orbit Fen Electrical',supplier_city:'Bengaluru',lead_time_days:9,reorder_point:10,target_stock:20,on_hand:'0',reserved:'0',available:'0',low_stock:true,suggested_quantity:'20'},
  { sku:'LBL-100X50',name:'100 × 50 mm thermal labels',unit:'roll',supplier_code:'SUP-HARBOR',supplier_name:'Cobalt Harbor Packaging',supplier_city:'Surat',lead_time_days:3,reorder_point:20,target_stock:40,on_hand:'28',reserved:'12',available:'16',low_stock:true,suggested_quantity:'24'},
  { sku:'BOX-420',name:'420 mm double-wall shipping carton',unit:'each',supplier_code:'SUP-HARBOR',supplier_name:'Cobalt Harbor Packaging',supplier_city:'Surat',lead_time_days:3,reorder_point:30,target_stock:60,on_hand:'37',reserved:'7',available:'30',low_stock:true,suggested_quantity:'30'},
  { sku:'BLT-M8-30',name:'M8 × 30 mm hex bolt',unit:'each',supplier_code:'SUP-ATLAS',supplier_name:'Atlas Vale Industrial',supplier_city:'Pune',lead_time_days:5,reorder_point:80,target_stock:160,on_hand:'175',reserved:'35',available:'140',low_stock:false,suggested_quantity:'0'}
];
export const previewData: DashboardData = {
  mode:'preview',generated_at:'2026-12-03T11:32:22.066Z',inventory,
  suppliers:[
    {code:'SUP-ATLAS',name:'Atlas Vale Industrial',city:'Pune',lead_time_days:5},
    {code:'SUP-HARBOR',name:'Cobalt Harbor Packaging',city:'Surat',lead_time_days:3},
    {code:'SUP-ORBIT',name:'Orbit Fen Electrical',city:'Bengaluru',lead_time_days:9}
  ],
  orders:[{
    id:'1',supplier_code:'SUP-ORBIT',supplier_name:'Orbit Fen Electrical',status:'APPROVED',created_by:'local-demo-operator',
    created_at:'2026-12-03T11:21:06.856Z',reviewed_by:'erpbridge_reviewer',reviewed_at:'2026-12-03T11:32:22.066Z',
    item_count:2,total_units:'50',lines:[{sku:'FUSE-5A',name:'5 A DIN rail fuse',quantity:'30'},{sku:'SENS-M12',name:'M12 inductive proximity sensor',quantity:'20'}]
  }],
  audit:[
    {id:'2',order_id:'1',action:'ORDER_APPROVED',actor:'erpbridge_reviewer',created_at:'2026-12-03T11:32:22.066Z'},
    {id:'1',order_id:'1',action:'DRAFT_CREATED',actor:'local-demo-operator',created_at:'2026-12-03T11:21:06.856Z'}
  ]
};

export const asNumber = (v: number|string) => Number(v) || 0;
export const compact = (v: number) => new Intl.NumberFormat('en-IN').format(v);
export function niceDate(date: string|null|undefined) {
  if (!date) return '—';
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? '—' : new Intl.DateTimeFormat('en-IN',{ day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(d);
}
export function statusClass(status: string) { return status === 'APPROVED' ? 'approved' : status === 'REJECTED' ? 'rejected' : 'draft'; }
