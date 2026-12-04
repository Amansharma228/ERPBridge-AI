/** Dashboard AI: read-only MCP tools + local Ollama. No purchasing permissions. */
import ollama, { type Message, type Tool } from 'ollama';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { fileURLToPath } from 'node:url';
import { isReorderQuantityQuestion, formatVerifiedReorderReport } from './reorder-report.js';
import { isLowStockTableQuestion, formatVerifiedLowStockTable } from './low-stock-table.js';

const ALLOWED = new Set(['get_inventory','find_low_stock','get_supplier','suggest_reorder']);
const MODEL = process.env.OLLAMA_MODEL || 'qwen3:1.7b';

export type ChatTurn = { role: 'user' | 'assistant'; content: string };
export type Trace = { tool: string; status: 'ok' | 'error'; description: string };

const SYSTEM = `You are ERPBridge AI, an assistant for a FICTIONAL inventory/procurement demo.
Use available tools when answering business-data questions. Never invent stock quantities,
reorder points, supplier names, or purchase orders. Supplier codes are NOT supplier names.
A product needs a reorder when available <= reorder_point (INCLUDING equality).
If the user requests supplier names, call get_supplier for each unique supplier code.
You cannot write, create, approve, reject, or submit orders. If asked, explain that
only the separate human-operated workflow can perform those operations.
Mention that business data is fictional when appropriate. Be concise and factual.`;

export async function answerDashboardQuestion(question: string, history: ChatTurn[]): Promise<{
  answer: string; trace: Trace[]; model: string;
}> {
  const client = new Client({ name: 'erpbridge-dashboard-assistant', version: '0.4.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL('./dashboard-mcp.js', import.meta.url))]
  });
  const trace: Trace[] = [];
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();

    // Qwen 1.7B sometimes skips tool calls for short follow-up questions.
    // Route aggregate reorder-quantity questions deterministically through the
    // read-only MCP tool instead of relying on the language model to choose it.
    if (isReorderQuantityQuestion(question)) {
      if (!tools.some(t => t.name === 'suggest_reorder')) {
        return { answer: 'Reorder recommendations are unavailable: the MCP tool was not advertised.', trace, model: MODEL };
      }
      const result = await client.callTool({ name: 'suggest_reorder', arguments: { limit: 100 } });
      trace.push({ tool: 'suggest_reorder', status: result.isError ? 'error' : 'ok', description: 'Verified reorder quantities' });
      if (result.isError) {
        return { answer: 'The ERP reorder tool could not retrieve verified recommendations. No quantity was estimated.', trace, model: MODEL };
      }
      try {
        return { answer: formatVerifiedReorderReport(result.structuredContent), trace, model: MODEL };
      } catch (error) {
        console.error('ERPBridge reorder validation failed:', error instanceof Error ? error.message : 'unknown');
        return { answer: 'The ERP reorder tool returned incomplete or inconsistent data. No quantity was estimated.', trace, model: MODEL };
      }
    }

    // Tiny local models can output malformed Markdown tables. If the user
    // explicitly requests a low-stock table, derive the Markdown directly from
    // verified read-only MCP data instead of asking the model to format it.
    if (isLowStockTableQuestion(question)) {
      if (!tools.some(t => t.name === 'find_low_stock')) {
        return { answer: 'The low-stock MCP tool is unavailable.', trace, model: MODEL };
      }
      const result = await client.callTool({ name: 'find_low_stock', arguments: { limit: 100 } });
      trace.push({ tool: 'find_low_stock', status: result.isError ? 'error' : 'ok', description: 'Verified low-stock inventory table' });
      if (result.isError) {
        return { answer: 'The ERP inventory tool could not retrieve verified low-stock data.', trace, model: MODEL };
      }
      try {
        return { answer: formatVerifiedLowStockTable(result.structuredContent), trace, model: MODEL };
      } catch (error) {
        console.error('ERPBridge inventory validation failed:', error instanceof Error ? error.message : 'unknown');
        return { answer: 'The ERP tool returned inconsistent inventory data, so no table was generated.', trace, model: MODEL };
      }
    }

    const aiTools: Tool[] = tools.filter(t => ALLOWED.has(t.name)).map(t => ({
      type: 'function',
      function: { name: t.name, description: t.description ?? '', parameters: t.inputSchema as Tool['function']['parameters'] }
    }));
    const messages: Message[] = [
      { role: 'system', content: SYSTEM },
      ...history.slice(-8).map(h => ({ role: h.role, content: h.content } as Message)),
      { role: 'user', content: question }
    ];
    let usedTool = false;
    const asksSupplier = /\b(supplier|suppliers|vendor|vendors|who supplies|lead time)\b/i.test(question);
    for (let round = 0; round < 5; round++) {
      const response = await ollama.chat({ model: MODEL, messages, tools: aiTools, think: false, stream: false });
      messages.push(response.message);
      const calls = response.message.tool_calls ?? [];
      if (calls.length === 0) {
        // Never pass off a non-tool-generated inventory answer as verified.
        if (!usedTool && /\b(stock|supplier|product|purchase|order|inventory|reorder)\b/i.test(question)) {
          return { answer: 'I could not verify that request with the ERP tools. Please try asking for low-stock products or a specific SKU.', trace, model: MODEL };
        }
        return { answer: response.message.content?.trim() || 'No answer was returned.', trace, model: MODEL };
      }
      for (const call of calls) {
        const name = call.function.name;
        if (!ALLOWED.has(name)) throw new Error(`Tool not permitted: ${name}`);
        const args = call.function.arguments;
        if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Invalid tool arguments');
        const result = await client.callTool({ name, arguments: args });
        trace.push({ tool: name, status: result.isError ? 'error' : 'ok', description: name.replace(/_/g, ' ') });
        if (!result.isError) usedTool = true;
        let payload: unknown = result.isError ? { error: result.content } : result.structuredContent ?? result.content;
        if (name === 'find_low_stock' && asksSupplier && !result.isError) {
          // Deterministic completeness: the smaller local model often omits
          // supplier lookups. Enrich data via actual MCP queries, never guess.
          const rows = (result.structuredContent as { items?: unknown } | undefined)?.items;
          if (Array.isArray(rows)) {
            const suppliers = new Map<string, { name: string; lead_time_days: number }>();
            const codes = Array.from(new Set(rows.map((r: any) => String(r.supplier_code ?? ''))));
            for (const code of codes) {
              const info = await client.callTool({ name: 'get_supplier', arguments: { code } });
              trace.push({ tool: 'get_supplier', status: info.isError ? 'error' : 'ok', description: code });
              const supplier = (info.structuredContent as { supplier?: { name: string; lead_time_days: number } } | undefined)?.supplier;
              if (info.isError || !supplier?.name) throw new Error(`Could not retrieve supplier ${code}`);
              suppliers.set(code, supplier);
            }
            const lines = rows.map((row: any) => {
              const s = suppliers.get(String(row.supplier_code));
              return `${row.name} (${row.sku}): ${row.available} available; reorder point ${row.reorder_point}; ${s?.name}, lead time ${s?.lead_time_days} days`;
            });
            return { answer: `Verified low-stock report (at or below reorder point):\n\n${lines.map((line: string, i: number) => `${i+1}. ${line}`).join('\n')}`, trace, model: MODEL };
          }
        }
        messages.push({ role: 'tool', tool_name: name, content: JSON.stringify(payload) });
      }
    }
    return { answer: 'The assistant reached its tool-call limit. Try a narrower question.', trace, model: MODEL };
  } finally {
    await client.close();
  }
}
