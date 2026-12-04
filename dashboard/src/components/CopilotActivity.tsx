import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { BrainCircuit, CheckCircle2, Clock3, Database, TriangleAlert } from 'lucide-react';

type ToolTrace = { tool: string; status: string; description: string };

/**
 * Only the waiting state is shown while a request is in flight. The API currently
 * returns MCP trace data with its final response, not as live events.
 */
export function ThinkingIndicator() {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const start = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const detail = seconds < 5
    ? 'Waiting for the local AI and MCP response…'
    : seconds < 20
      ? 'Your local model is still processing this request…'
      : 'Complex questions can take longer on a local model…';

  return (
    <motion.div
      className="copilot-thinking"
      role="status"
      aria-label="AI request in progress"
      initial={{ opacity: 0, y: 10, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.98 }}
      transition={{ duration: 0.25 }}
    >
      <div className="copilot-thinking-icon"><BrainCircuit size={19} /></div>
      <div className="copilot-thinking-copy">
        <strong>ERPBridge is working</strong>
        <span>{detail}</span>
        <div className="copilot-thinking-dots" aria-hidden="true"><i /><i /><i /></div>
      </div>
      <div className="copilot-thinking-time" aria-hidden="true"><Clock3 size={12} /> {seconds}s</div>
      <div className="copilot-thinking-progress" aria-hidden="true" />
    </motion.div>
  );
}

/** These badges show ACTUAL completed MCP calls returned by /api/assistant. */
export function ToolActivity({ trace }: { trace?: ToolTrace[] }) {
  if (!trace?.length) return null;

  return (
    <div className="copilot-tool-activity" aria-label="Completed MCP tool activity">
      <div className="copilot-tool-heading">
        <Database size={13} /> <span>MCP TOOL ACTIVITY</span>
        <span className="copilot-tool-counter">{trace.length} completed</span>
      </div>
      <div className="copilot-tool-list">
        {trace.map((item, index) => {
          const ok = item.status === 'ok';
          return (
            <motion.span
              key={`${item.tool}-${index}`}
              className={`copilot-tool-chip ${ok ? 'copilot-tool-ok' : 'copilot-tool-error'}`}
              title={item.description}
              initial={{ opacity: 0, y: 7, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: Math.min(index * 0.09, 0.45), duration: 0.28 }}
            >
              {ok ? <CheckCircle2 size={13} /> : <TriangleAlert size={13} />}
              <span>{item.tool.replace(/_/g, ' ')}</span>
              <small>{ok ? 'Verified' : 'Failed'}</small>
            </motion.span>
          );
        })}
      </div>
    </div>
  );
}
