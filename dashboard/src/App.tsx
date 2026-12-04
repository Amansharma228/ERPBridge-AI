import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BarChart3, Bell,
  Box, Boxes, BrainCircuit, Check, CheckCheck, ChevronDown, ChevronRight,
  ChevronUp, CircleDot, Clock3, Command, Database, Download, FileCheck2,
  FileClock, Filter, Fingerprint, Globe2, LayoutDashboard, Layers3, ListChecks,
  Menu, MessageSquareText, Network, Package, PackageSearch, Radio, RefreshCw,
  Search, Send, ShieldCheck, SlidersHorizontal, Sparkles, TriangleAlert, Truck,
  UserRound, WandSparkles, X, Zap
} from 'lucide-react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis
} from 'recharts';
import DeferredSupplyNetwork from './components/DeferredSupplyNetwork';
import { ThinkingIndicator, ToolActivity } from './components/CopilotActivity';
import { asNumber, compact, niceDate, previewData, statusClass,
  type AuditEvent, type DashboardData, type Inventory, type PurchaseOrder } from './data';

type Page = 'overview'|'inventory'|'procurement'|'network'|'assistant'|'audit';
type Message = { role: 'assistant'|'user'; content: string; trace?: {tool:string;status:string;description:string}[]; error?:boolean };
const nav: { id:Page; label:string; icon:typeof LayoutDashboard }[] = [
  {id:'overview',label:'Command Center',icon:LayoutDashboard},
  {id:'inventory',label:'Inventory',icon:Boxes},
  {id:'procurement',label:'Procurement',icon:FileCheck2},
  {id:'network',label:'Supply Network',icon:Network},
  {id:'assistant',label:'AI Copilot',icon:BrainCircuit},
  {id:'audit',label:'Audit Trail',icon:ListChecks}
];
const pageTitle:Record<Page,string> = {
  overview:'Command Center',inventory:'Inventory Intelligence',procurement:'Procurement Workspace',
  network:'Supply Network',assistant:'AI Copilot',audit:'Audit Trail'
};
const ease = [0.22,1,0.36,1] as const;
const fadeUp = { initial:{opacity:0,y:20}, animate:{opacity:1,y:0}, transition:{duration:0.6,ease} };

function Logo({ compactLogo=false }: { compactLogo?:boolean }) {
  return <div className="brand"><div className="brand-symbol"><span className="brand-core"/><span className="brand-ring"/></div>
    {!compactLogo&&<div className="brand-name">ERPBRIDGE<span>AI</span><small>INTELLIGENCE PLATFORM</small></div>}</div>;
}
function StatusPill({ live }: {live:boolean}) {
  return <span className={`status-pill ${live?'online':'preview'}`}>
    <span className="live-dot"/>{live?'LIVE DATABASE':'PREVIEW DATA'}
  </span>;
}
function SectionHeading({ kicker, title, caption, action }: {kicker?:string;title:string;caption?:string;action?:ReactNode}) {
  return <div className="section-heading"><div><div className="eyebrow">{kicker}</div><h2>{title}</h2>{caption&&<p>{caption}</p>}</div>{action}</div>;
}
function Card({ children, className='' }: {children:ReactNode;className?:string}) { return <div className={`panel ${className}`}>{children}</div>; }
function Badge({ status }: {status:string}) { return <span className={`badge badge-${statusClass(status)}`}><span/> {status}</span>; }
function Metric({ label, value, suffix, icon:Icon, accent, note, index=0 }: {label:string;value:string|number;suffix?:string;icon:typeof Activity;accent:string;note:string;index?:number}) {
  return <motion.div {...fadeUp} transition={{delay:0.08*index,duration:0.55,ease}} className="metric-card" style={{'--accent':accent} as React.CSSProperties}>
    <div className="metric-top"><span>{label}</span><span className="metric-icon"><Icon size={17}/></span></div>
    <div className="metric-value">{value}<small>{suffix}</small></div>
    <div className="metric-note"><span className="small-orb"/> {note}</div>
    <div className="metric-glow"/>
  </motion.div>;
}
function MiniProgress({available,reorder,target}: {available:number;reorder:number;target:number}) {
  const pct=Math.min(100,Math.round(available/Math.max(target,1)*100));
  const risk=available<=reorder;
  return <div className="progress-wrap"><div className="progress-track"><span style={{width:`${pct}%`,background:risk?'linear-gradient(90deg,#dc8260,#f0bc72)':'linear-gradient(90deg,#40a7b9,#4de0cc)'}}/></div><small>{pct}% of target</small></div>;
}
function InventoryRow({item,onClick,active=false}: {item:Inventory;onClick?:()=>void;active?:boolean}) {
  return <button type="button" className={`inventory-row ${active?'selected':''}`} onClick={onClick}>
    <div className="item-icon"><Package size={17}/></div>
    <div className="item-name"><strong>{item.name}</strong><small>{item.sku}</small></div>
    <div className="item-progress"><MiniProgress available={asNumber(item.available)} reorder={item.reorder_point} target={item.target_stock}/></div>
    <span className={`item-count ${item.low_stock?'risk':''}`}>{item.available} <small>/{item.reorder_point}</small></span>
    <span className={`item-risk ${item.low_stock?'warn':'healthy'}`}>{item.low_stock?'REORDER':'HEALTHY'}</span>
    <ChevronRight size={16} className="row-chevron"/>
  </button>;
}
function EventIcon({action}:{action:string}) { return action==='ORDER_APPROVED'?<CheckCheck size={17}/>:action==='ORDER_REJECTED'?<X size={17}/>:<FileClock size={17}/>; }
function EventList({ events, limit }: {events:AuditEvent[];limit?:number}) {
  return <div className="event-list">{events.slice(0,limit??events.length).map(event=><div className="event-item" key={event.id}>
    <div className={`event-icon ${event.action==='ORDER_APPROVED'?'is-approved':event.action==='ORDER_REJECTED'?'is-rejected':''}`}><EventIcon action={event.action}/></div>
    <div className="event-desc"><strong>{event.action.split('_').join(' ').toLowerCase().replace(/^./, s=>s.toUpperCase())}</strong><span>Purchase order #{event.order_id} · {event.actor}</span></div>
    <time>{niceDate(event.created_at)}</time>
  </div>)}{events.length===0&&<div className="empty-inline">No audit events yet</div>}</div>;
}
function ChartTooltip({active,payload,label}: {active?:boolean;payload?:Array<{name:string;value:number;color:string}>;label?:string}) {
  if (!active||!payload?.length) return null;
  return <div className="chart-tip"><b>{label}</b>{payload.map((row,i)=><div key={i}><span style={{background:row.color}}/>{row.name}<strong>{row.value}</strong></div>)}</div>;
}
function InventoryChart({items}:{items:Inventory[]}) {
  const rows=items.map(x=>({sku:x.sku.replace('LBL-100X50','LABELS').replace('SENS-M12','SENSOR').replace('BLT-M8-30','BOLTS').replace('FUSE-5A','FUSE').replace('BOX-420','BOX'),Available:asNumber(x.available),'Reorder point':x.reorder_point}));
  return <div className="chart-wrap" role="img" aria-label="Current available inventory compared with reorder points">
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} barGap={4} barCategoryGap="27%" margin={{top:12,right:5,left:-27,bottom:3}}>
        <CartesianGrid stroke="#242a39" vertical={false} strokeDasharray="2 5"/>
        <XAxis dataKey="sku" tick={{fill:'#82899a',fontSize:10}} tickLine={false} axisLine={false} dy={12}/>
        <YAxis tick={{fill:'#737b90',fontSize:11}} axisLine={false} tickLine={false}/>
        <Tooltip content={<ChartTooltip/>} cursor={{fill:'rgba(255,255,255,0.02)'}}/>
        <Bar dataKey="Available" fill="#a28bf4" radius={[5,5,0,0]} maxBarSize={21}/>
        <Bar dataKey="Reorder point" fill="#2a6876" radius={[5,5,0,0]} maxBarSize={21}/>
      </BarChart>
    </ResponsiveContainer>
  </div>;
}
function PipelineRing({orders}:{orders:PurchaseOrder[]}) {
  const approved=orders.filter(o=>o.status==='APPROVED').length;
  const draft=orders.filter(o=>o.status==='DRAFT').length;
  const rejected=orders.filter(o=>o.status==='REJECTED').length;
  const data=orders.length?[
    {name:'Approved',value:approved,color:'#45d8bd'},
    {name:'Draft',value:draft,color:'#aa8ef1'},
    {name:'Rejected',value:rejected,color:'#e48880'}
  ].filter(x=>x.value>0):[{name:'No orders',value:1,color:'#293044'}];
  return <div className="pipeline-content"><div className="donut"><ResponsiveContainer width="100%" height="100%"><PieChart>
    <Pie data={data} innerRadius="72%" outerRadius="90%" dataKey="value" stroke="none" paddingAngle={4} startAngle={90} endAngle={-270}>
      {data.map(x=><Cell key={x.name} fill={x.color}/>)}
    </Pie></PieChart></ResponsiveContainer><div className="donut-center"><strong>{orders.length}</strong><span>ORDERS</span></div></div>
    <div className="pipeline-legend">{[['Approved',approved,'#45d8bd'],['Draft',draft,'#aa8ef1'],['Rejected',rejected,'#e48880']].map(([label,n,color])=><div key={String(label)}><span className="legend-dot" style={{background: String(color)}}/>{label}<b>{n}</b></div>)}</div>
  </div>;
}
function Overview({data,navigate}: {data:DashboardData;navigate:(p:Page)=>void}) {
  const risk = data.inventory.filter(i=>i.low_stock);
  const planned = risk.reduce((n,item)=>n+asNumber(item.suggested_quantity),0);
  const approved = data.orders.filter(o=>o.status==='APPROVED').length;
  const out = risk.filter(x=>asNumber(x.available)===0).length;
  return <motion.div className="page" {...fadeUp}>
    <div className="hero-head"><div><div className="eyebrow"><span className="line-accent"/> OPERATIONAL OVERVIEW <span className="hero-dot">/</span> 01</div>
      <h1>Intelligence in <em>motion.</em></h1><p>A unified command center for inventory signals, supplier relationships, and procurement decisions.</p></div>
      <div className="hero-deco"><div className="circle-icon"><Zap size={21}/></div><span>SEE THE SIGNAL.<br/>TAKE THE NEXT STEP.</span></div>
    </div>
    <div className="metrics">
      <Metric label="Products tracked" value={data.inventory.length} icon={Boxes} accent="#a78bfa" note="Across inventory catalog" index={0}/>
      <Metric label="Needs attention" value={risk.length} icon={TriangleAlert} accent="#efac79" note={`${out} currently out of stock`} index={1}/>
      <Metric label="Suggested units" value={compact(planned)} icon={Truck} accent="#5bd9cc" note="Based on demo reorder policy" index={2}/>
      <Metric label="Orders approved" value={approved} icon={CheckCheck} accent="#77abff" note={`${data.orders.length} total purchase order${data.orders.length===1?'':'s'}`} index={3}/>
    </div>
    <div className="overview-grid">
      <Card className="network-panel"><div className="panel-head"><div><div className="panel-kicker">INTERACTIVE / 3D VIEW</div><h3>Supply network</h3><p>Explore connected suppliers around your ERP core.</p></div><button className="ghost-button" onClick={()=>navigate('network')}>Explore <ArrowUpRight size={16}/></button></div>
        <DeferredSupplyNetwork suppliers={data.suppliers}/></Card>
      <Card className="priority-panel"><div className="panel-head"><div><div className="panel-kicker">AUTOMATED / BUSINESS RULES</div><h3>Priority signals</h3><p>Products at or below reorder threshold.</p></div><span className="count-chip">{risk.length} ALERTS</span></div>
        <div className="priority-list">{risk.slice(0,4).map((item,i)=><div className="priority-row" key={item.sku}><span className={`priority-number ${i<2?'high':''}`}>0{i+1}</span><div><strong>{item.name}</strong><small>{item.sku} · {item.supplier_name}</small></div><div className="priority-qty"><b>{item.suggested_quantity}</b><span>UNITS</span></div></div>)}</div>
        <button className="panel-action" onClick={()=>navigate('inventory')}>View all inventory signals <ArrowRight size={16}/></button>
      </Card>
    </div>
    <div className="analytics-grid">
      <Card className="chart-panel"><div className="panel-head"><div><div className="panel-kicker">INVENTORY / CURRENT SNAPSHOT</div><h3>Stock versus threshold</h3><p>Available units compared with configured reorder levels.</p></div><div className="chart-legend"><span><i className="purple"/> Available</span><span><i className="cyan"/> Reorder point</span></div></div><InventoryChart items={data.inventory}/></Card>
      <Card className="pipeline-panel"><div className="panel-head"><div><div className="panel-kicker">PROCUREMENT / STATUS</div><h3>Order pipeline</h3><p>Current purchase order distribution.</p></div><button className="icon-chip" onClick={()=>navigate('procurement')} aria-label="View procurement"><ArrowUpRight size={16}/></button></div><PipelineRing orders={data.orders}/></Card>
    </div>
    <Card className="activity-panel"><div className="panel-head"><div><div className="panel-kicker">AUDIT / TRACEABILITY</div><h3>Recent operations</h3></div><button className="ghost-button" onClick={()=>navigate('audit')}>All activity <ArrowRight size={16}/></button></div><EventList events={data.audit} limit={3}/></Card>
  </motion.div>;
}
function InventoryPage({data,search}: {data:DashboardData;search:string}) {
  const [filter,setFilter] = useState<'all'|'at-risk'|'healthy'>('all');
  const [selected,setSelected] = useState<string|null>(null);
  const items=data.inventory.filter(x=>(filter==='all'||(filter==='at-risk'?x.low_stock:!x.low_stock))&&`${x.name} ${x.sku} ${x.supplier_name}`.toLowerCase().includes(search.toLowerCase()));
  const active = data.inventory.find(x=>x.sku===selected) ?? items[0];
  return <motion.div className="page" {...fadeUp}>
    <SectionHeading kicker="INVENTORY / MONITORING" title="Every item. One clear picture." caption="Trace availability, thresholds, and replenishment recommendations in real time when connected."/>
    <div className="toolbar"><div className="filter-tabs">{[['all','All products'],['at-risk','Needs attention'],['healthy','Healthy']].map(([id,label])=><button className={filter===id?'active':''} key={id} onClick={()=>setFilter(id as typeof filter)}>{label}</button>)}</div><span className="toolbar-count">{items.length} PRODUCTS</span></div>
    <div className="two-col-main"><Card className="inventory-table"><div className="table-header"><span>PRODUCT / SKU</span><span className="table-header-stock">STOCK HEALTH</span><span>AVAILABLE</span><span>STATUS</span><span/></div>{items.map(item=><InventoryRow key={item.sku} item={item} onClick={()=>setSelected(item.sku)} active={active?.sku===item.sku}/>)}{items.length===0&&<div className="empty-inline">No matching products found.</div>}</Card>
      <Card className="detail-card">{active ? <><div className="panel-kicker">PRODUCT / INSPECTOR</div><div className="detail-icon"><Box size={27}/></div><h3>{active.name}</h3><div className="mono-detail">{active.sku}</div><div className="detail-status"><span className={active.low_stock?'warn':'healthy'}><CircleDot size={12}/> {active.low_stock?'REORDER RECOMMENDED':'WITHIN STOCK POLICY'}</span></div>
        <div className="detail-meter"><div className="meter-row"><span>Available stock</span><strong>{active.available} <small>{active.unit}</small></strong></div><MiniProgress available={asNumber(active.available)} reorder={active.reorder_point} target={active.target_stock}/></div>
        <div className="detail-line"><span>Reorder point</span><b>{active.reorder_point}</b></div><div className="detail-line"><span>Target stock</span><b>{active.target_stock}</b></div><div className="detail-line"><span>Reserved</span><b>{active.reserved}</b></div><div className="detail-line"><span>Suggested reorder</span><b className="accent-value">{active.suggested_quantity} units</b></div>
        <div className="detail-supplier"><Truck size={18}/><div><small>PRIMARY SUPPLIER</small><strong>{active.supplier_name}</strong><span>{active.supplier_city} · {active.lead_time_days} day lead time</span></div></div>
        </>:<div className="empty-inline">Select a product to see details.</div>}</Card></div>
  </motion.div>;
}
function ProcurementPage({data,search}:{data:DashboardData;search:string}) {
  const [selected,setSelected]=useState<string|null>(null);
  const orders = data.orders.filter(x=>`${x.id} ${x.supplier_name} ${x.status}`.toLowerCase().includes(search.toLowerCase()));
  const active = data.orders.find(o=>o.id===selected)??orders[0];
  return <motion.div className="page" {...fadeUp}>
    <SectionHeading kicker="PROCUREMENT / CONTROL" title="Every decision, accounted for." caption="A transparent view of purchase-order drafts, review status, and the audit trail."/>
    <div className="notice-bar"><ShieldCheck size={19}/><span><strong>Human approval boundary.</strong> The dashboard is read-only. Only the separate local reviewer workflow can approve or reject a draft.</span><span className="notice-label">SECURED</span></div>
    <div className="procurement-kpis"><div><span>Purchase orders</span><strong>{data.orders.length}</strong></div><div><span>Awaiting review</span><strong>{data.orders.filter(x=>x.status==='DRAFT').length}</strong></div><div><span>Approved</span><strong>{data.orders.filter(x=>x.status==='APPROVED').length}</strong></div><div><span>Rejected</span><strong>{data.orders.filter(x=>x.status==='REJECTED').length}</strong></div></div>
    <div className="two-col-main"><Card className="orders-table"><div className="orders-header"><span>ORDER</span><span>SUPPLIER</span><span>UNITS</span><span>STATUS</span><span/></div>{orders.map(order=><button className={`order-row ${active?.id===order.id?'selected':''}`} onClick={()=>setSelected(order.id)} key={order.id}><span className="order-id"><FileCheck2 size={17}/> PO-{String(order.id).padStart(4,'0')}</span><span>{order.supplier_name}</span><span>{order.total_units}</span><Badge status={order.status}/><ChevronRight size={16}/></button>)}{orders.length===0&&<div className="empty-inline">No matching purchase orders.</div>}</Card>
      <Card className="detail-card order-detail">{active ? <><div className="panel-kicker">ORDER / DETAILS</div><div className="order-detail-top"><div><h3>PO-{String(active.id).padStart(4,'0')}</h3><span>Created {niceDate(active.created_at)}</span></div><Badge status={active.status}/></div>
        <div className="detail-line"><span>Supplier</span><b>{active.supplier_name}</b></div><div className="detail-line"><span>Created by</span><b>{active.created_by}</b></div><div className="detail-line"><span>Items</span><b>{active.item_count}</b></div><div className="detail-line"><span>Quantity</span><b>{active.total_units} units</b></div><div className="detail-line"><span>Reviewed by</span><b>{active.reviewed_by||'Pending'}</b></div>
        <div className="line-items"><span>ORDER LINES</span>{active.lines?.length ? active.lines.map(x=><div key={x.sku}><span>{x.name}</span><b>{x.quantity}</b></div>):<small>Line details unavailable</small>}</div>
        <div className="security-note"><Fingerprint size={18}/> Approval rights are never exposed to the browser or AI Copilot.</div>
        </>:<div className="empty-inline">No orders yet. Create a draft from the local CLI.</div>}</Card>
    </div>
  </motion.div>;
}
function NetworkPage({data}:{data:DashboardData}) {
  return <motion.div className="page" {...fadeUp}><SectionHeading kicker="SYSTEMS / CONNECTIVITY" title="Connected by design." caption="An abstract 3D relationship view of your ERP core and supplier ecosystem. Nodes are conceptual, not geographic coordinates."/>
    <div className="network-page-grid"><Card className="network-showcase"><DeferredSupplyNetwork suppliers={data.suppliers} large/></Card>
      <Card className="supplier-list"><div className="panel-kicker">UPSTREAM / PARTNERS</div><h3>Supplier directory</h3><p>{data.suppliers.length} relationships in this fictional supply network.</p>
        {data.suppliers.map((s,i)=><div className="supplier-row" key={s.code}><span className="supplier-icon" style={{color:['#6c9dfb','#ae88ff','#45decf'][i%3]}}><Globe2 size={20}/></span><div><strong>{s.name}</strong><small>{s.city} · {s.code}</small></div><span>{s.lead_time_days}d <small>LEAD</small></span></div>)}
        <div className="security-note"><Radio size={18}/> All nodes display your database's fictional suppliers.</div>
      </Card>
    </div>
  </motion.div>;
}
function AuditPage({data}:{data:DashboardData}) {
  const exportCSV=()=>{
    const rows=[['Event ID','Order','Action','Actor','Timestamp'],...data.audit.map(e=>[e.id,e.order_id,e.action,e.actor,e.created_at])];
    const csv=rows.map(row=>row.map(v=>`"${String(v).replace(/"/g,'""')}"`).join(',')).join('\r\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='erpbridge-audit.csv';link.click();URL.revokeObjectURL(url);
  };
  return <motion.div className="page" {...fadeUp}><SectionHeading kicker="GOVERNANCE / TRACEABILITY" title="Trust is in the details." caption="An immutable-style chronological display of database audit events for fictional purchasing activity." action={<button className="outline-button" onClick={exportCSV}><Download size={16}/> Export CSV</button>}/>
    <Card className="audit-content"><div className="audit-top"><div><ShieldCheck size={24}/><h3>Operations ledger</h3></div><span>{data.audit.length} LATEST EVENTS</span></div><EventList events={data.audit}/></Card>
    <div className="foot-note"><Fingerprint size={16}/> Audit entries shown are sourced from the database. This interface cannot edit or delete them.</div>
  </motion.div>;
}
const suggestions=[
  'Which products are running low on stock?',
  'List low-stock products and their supplier names.',
  'How many units should we reorder?',
  'Tell me about SKU FUSE-5A.'
];
function AssistantPage({live}:{live:boolean}) {
  const [messages,setMessages] = useState<Message[]>([{role:'assistant',content:'Welcome to ERPBridge Intelligence. I can inspect inventory, suppliers, and reorder recommendations using our read-only MCP tools. What would you like to know?'}]);
  const [question,setQuestion]=useState('');
  const [busy,setBusy]=useState(false);
  const chatScroll = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const [showJump, setShowJump] = useState(false);
  useEffect(() => {
    if (followLatest.current && chatScroll.current) {
      const box = chatScroll.current;
      box.scrollTop = box.scrollHeight;
    }
  }, [messages, busy]);
  const trackChatScroll = () => {
    const box = chatScroll.current;
    if (!box) return;
    const isReadingEarlier = box.scrollHeight - box.scrollTop - box.clientHeight > 90;
    followLatest.current = !isReadingEarlier;
    setShowJump(isReadingEarlier);
  };
  const jumpToLatest = () => {
    followLatest.current = true;
    setShowJump(false);
    if (chatScroll.current) chatScroll.current.scrollTo({top: chatScroll.current.scrollHeight, behavior: 'smooth'});
  };
  const ask=async (text=question)=>{
    const query=text.trim();if(!query||busy)return;
    followLatest.current = true;
    setShowJump(false);
    const history = messages.filter(m=>!m.error).slice(-8).map(m=>({role:m.role,content:m.content}));
    setMessages(old=>[...old,{role:'user',content:query}]);setQuestion('');setBusy(true);
    try {
      const res=await fetch('/api/assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:query,history})});
      const data=await res.json() as {answer?:string;error?:string;trace?:Message['trace']};
      if(!res.ok) throw new Error(data.error||'Assistant is unavailable');
      setMessages(old=>[...old,{role:'assistant',content:data.answer||'No answer returned',trace:data.trace}]);
    } catch(e) { setMessages(old=>[...old,{role:'assistant',content:e instanceof Error?e.message:'Local AI unavailable',error:true}]); }
    finally {setBusy(false);}
  };
  const submit=(e:FormEvent)=>{e.preventDefault();void ask();};
  return <motion.div className="page assistant-page" {...fadeUp}><SectionHeading kicker="COGNITIVE / OPERATIONS" title="Ask better questions." caption="Your local Qwen model can interpret requests and query the read-only MCP server. No external paid AI API."/>
    <div className="assistant-layout"><Card className="chat-shell"><div className="chat-title"><div className="chat-avatar"><Sparkles size={20}/></div><div><strong>ERPBridge Copilot</strong><span><span className="live-dot"/> LOCAL QWEN · READ-ONLY MCP</span></div><span className="ml-auto">ALPHA</span></div>
        <div className="messages" ref={chatScroll} onScroll={trackChatScroll} role="log" aria-label="AI conversation">{messages.map((m,i)=><motion.div initial={{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:0.3}} key={i} className={`message ${m.role==='user'?'from-user':'from-ai'} ${m.error?'message-error':''}`}>
          <div className="message-icon">{m.role==='user'?<UserRound size={15}/>:<BrainCircuit size={15}/>}</div>
          <div className="message-body"><span className="message-author">{m.role==='user'?'YOU':'ERPBRIDGE INTELLIGENCE'}</span><div className="message-text">
  {m.role === "assistant" ? (
    <ReactMarkdown remarkPlugins={[remarkGfm]}>
      {m.content}
    </ReactMarkdown>
  ) : (
    m.content
  )}
</div>
            <ToolActivity trace={m.trace}/>
          </div>
        </motion.div>)}<AnimatePresence>{busy&&<ThinkingIndicator key="waiting"/>}</AnimatePresence></div>
        {showJump&&<button type="button" className="jump-to-latest" onClick={jumpToLatest}>↓ Jump to latest</button>}
        <form className="chat-input" onSubmit={submit}><input value={question} onChange={e=>setQuestion(e.target.value)} disabled={busy} maxLength={800} placeholder="Ask about stock, suppliers, reorder suggestions..." aria-label="Ask ERPBridge AI a question"/><button type="submit" disabled={busy||!question.trim()} aria-label="Send question"><Send size={19}/></button></form>
        <div className="chat-disclaimer">{live?'Connected to PostgreSQL':'Preview mode: connect your local dashboard API + Ollama to enable responses'} · No purchase approvals via AI</div></Card>
      <div className="assistant-side"><Card className="suggestion-panel"><div className="panel-kicker">START A CONVERSATION</div><h3>Suggested prompts</h3>{suggestions.map(s=><button key={s} onClick={()=>void ask(s)} disabled={busy}><span>{s}</span><ArrowUpRight size={16}/></button>)}</Card>
        <Card className="assistant-safety"><div className="assistant-safety-icon"><ShieldCheck size={22}/></div><h3>Built for control.</h3><p>The AI client can only access read-only tools. Purchase approvals remain in a separate, restricted review workflow.</p><div><span>4</span> READ-ONLY TOOLS</div></Card></div></div>
  </motion.div>;
}
export default function App() {
  const [page,setPage]=useState<Page>('overview');
  const [data,setData]=useState<DashboardData>(previewData);
  const [mode,setMode]=useState<'loading'|'live'|'preview'>('loading');
  const [search,setSearch]=useState('');
  const [mobileNav,setMobileNav]=useState(false);
  const [refreshing,setRefreshing]=useState(false);
  const load=useCallback(async()=>{
    setRefreshing(true);
    try {
      const response=await fetch('/api/dashboard',{cache:'no-store',signal:AbortSignal.timeout(9000)});
      if(!response.ok)throw new Error('Dashboard unavailable');
      const payload=await response.json() as DashboardData;
      if(!Array.isArray(payload.inventory)||!Array.isArray(payload.orders)||!Array.isArray(payload.suppliers)||!Array.isArray(payload.audit))throw new Error('Unexpected API data');
      setData({...payload,mode:'live'});setMode('live');
    } catch {setData(previewData);setMode('preview');}
    finally {setRefreshing(false);}
  },[]);
  useEffect(()=>{void load();const timer=window.setInterval(()=>void load(),60000);return()=>window.clearInterval(timer);},[load]);
  const risk=data.inventory.filter(i=>i.low_stock).length;
  const navigate=(p:Page)=>{setPage(p);setSearch('');setMobileNav(false);window.scrollTo({top:0,behavior:'smooth'});};
  const navName=pageTitle[page];
  const today=new Intl.DateTimeFormat('en-IN',{day:'2-digit',month:'short',year:'numeric'}).format(new Date());
  const isLive=mode==='live';
  const inventorySearch=useMemo(()=>data.inventory.filter(i=>`${i.name} ${i.sku}`.toLowerCase().includes(search.toLowerCase())),[data,search]);
  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav?'mobile-open':''}`}>
      <div className="sidebar-brand"><Logo/><button className="mobile-close" aria-label="Close navigation" onClick={()=>setMobileNav(false)}><X size={19}/></button></div>
      <div className="sidebar-section-title">WORKSPACE <span>01</span></div>
      <nav className="navigation" aria-label="Main navigation">
        {nav.map(n=>{const Icon=n.icon;return <button key={n.id} className={`nav-link ${page===n.id?'active':''}`} onClick={()=>navigate(n.id)}>
          <Icon size={18}/><span>{n.label}</span>{n.id==='inventory'&&risk>0&&<span className="nav-count">{risk}</span>}{page===n.id&&<span className="nav-active-indicator"/>}
        </button>;})}
      </nav>
      <div className="sidebar-separator"/>
      <div className="sidebar-section-title">SYSTEM STATUS</div>
      <div className="sidebar-system"><span className="system-icon"><Database size={17}/></span><div><strong>PostgreSQL + MCP</strong><small>{isLive?'Connected locally':'Demo data preview'}</small></div><span className={`system-indicator ${isLive?'good':'warm'}`}/></div>
      <div className="sidebar-system"><span className="system-icon"><BrainCircuit size={17}/></span><div><strong>Local AI Engine</strong><small>Ollama · Qwen 1.7B</small></div><span className="system-indicator neutral"/></div>
      <div className="sidebar-bottom"><div className="side-spark"><div><WandSparkles size={17}/></div><strong>Intelligence, applied.</strong><p>Signals become action when data and decision-making meet.</p><button onClick={()=>navigate('assistant')}>Explore Copilot <ArrowRight size={15}/></button></div><div className="sidebar-footer">ERPBridge AI <span>v0.4 · INDEPENDENT DEMO</span></div></div>
    </aside>
    {mobileNav&&<div className="mobile-scrim" onClick={()=>setMobileNav(false)}/>}
    <div className="main-shell">
      <header className="topbar"><div className="topbar-left"><button className="mobile-menu" onClick={()=>setMobileNav(true)} aria-label="Open menu"><Menu size={21}/></button><span className="topbar-path">WORKSPACE</span><ChevronRight size={14}/><strong>{navName}</strong></div>
        <div className="topbar-right"><div className="search-box"><Search size={17}/><input type="search" placeholder="Search workspace" value={search} onChange={e=>setSearch(e.target.value)} aria-label="Search products or orders" onKeyDown={e=>{if(e.key==='Enter'&&page==='overview'&&inventorySearch.length){navigate('inventory');}}}/><kbd>⌘ K</kbd></div>
          <StatusPill live={isLive}/><button className="icon-btn refresh-btn" onClick={()=>void load()} disabled={refreshing} title="Refresh dashboard" aria-label="Refresh dashboard"><RefreshCw size={18} className={refreshing?'spin':''}/></button>
          <div className="profile"><div className="avatar">EB</div><div><strong>Demo Workspace</strong><small>{today}</small></div><ChevronDown size={14}/></div>
        </div></header>
      <div className="content-wrap">
        {mode==='preview'&&<div className="preview-note"><CircleDot size={15}/><span><b>Preview mode.</b> Dashboard API unavailable; showing fictional seeded records. Start the read-only API and refresh for live PostgreSQL data.</span><button onClick={()=>void load()}>Retry <ArrowRight size={14}/></button></div>}
        <AnimatePresence mode="wait">
          <div key={page}>
            {page==='overview'&&<Overview data={data} navigate={navigate}/>}
            {page==='inventory'&&<InventoryPage data={data} search={search}/>}
            {page==='procurement'&&<ProcurementPage data={data} search={search}/>}
            {page==='network'&&<NetworkPage data={data}/>}
            {page==='assistant'&&<AssistantPage live={isLive}/>}
            {page==='audit'&&<AuditPage data={data}/>}
          </div>
        </AnimatePresence>
        <footer className="site-footer"><span><span className="foot-glyph">◈</span> ERPBridge AI · Experimental enterprise showcase</span><span>Fictional data · No affiliation with HOSHŌ DIGITAL or Microsoft</span><span>BUILT FOR CLARITY <ArrowUpRight size={14}/></span></footer>
      </div>
    </div>
  </div>;
}
