import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowUpRight, BrainCircuit, Send, ShieldCheck, Sparkles, UserRound } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ThinkingIndicator, ToolActivity } from './CopilotActivity';

type Message = { role: 'assistant'|'user'; content: string; trace?: {tool:string;status:string;description:string}[]; error?:boolean };
const ease = [0.22, 1, 0.36, 1] as const;
const fadeUp = { initial:{opacity:0,y:20}, animate:{opacity:1,y:0}, transition:{duration:0.6,ease} };
function SectionHeading({ kicker, title, caption, action }: {kicker?:string;title:string;caption?:string;action?:ReactNode}) {
  return <div className="section-heading"><div><div className="eyebrow">{kicker}</div><h2>{title}</h2>{caption&&<p>{caption}</p>}</div>{action}</div>;
}
function Card({ children, className='' }: {children:ReactNode;className?:string}) {
  return <div className={`panel ${className}`}>{children}</div>;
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

export default AssistantPage;
