
import ollama, { type Message, type Tool } from "ollama";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { fileURLToPath } from "node:url";

const MODEL = "qwen3:1.7b";

type InventoryItem = {
  sku: string;
  name: string;
  available: string;
  reorder_point: number;
  supplier_code: string;
};

type Supplier = {
  name: string;
  lead_time_days: number;
};

const systemMessage: Message = {
  role: "system",
  content: `You are ERPBridge AI, an enterprise inventory assistant.
Use MCP tools for inventory questions.
Never invent inventory quantities or supplier names.
Supplier codes are not supplier names.
Low stock means available <= reorder_point.
Only report information supported by tool results.
If information is missing, explain that it is unavailable.
You cannot create or submit purchase orders.`
};

async function main() {
  const client = new Client({
    name: "erpbridge-chat",
    version: "0.1.0"
  });

  const serverPath = fileURLToPath(
    new URL("./index.js", import.meta.url)
  );

  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverPath]
  });

  const rl = createInterface({
    input: stdin,
    output: stdout
  });

  const messages: Message[] = [{ ...systemMessage }];
  let lastLowStock: InventoryItem[] = [];

  try {
    await client.connect(transport);

    const { tools } = await client.listTools();

    const allowed = new Set([
      "get_inventory",
      "find_low_stock",
      "get_supplier"
    ]);

    const aiTools: Tool[] = tools
      .filter(tool => allowed.has(tool.name))
      .map(tool => ({
        type: "function",
        function: {
          name: tool.name,
          description: tool.description ?? "",
          parameters:
            tool.inputSchema as Tool["function"]["parameters"]
        }
      }));

    async function supplierReport(
      items: InventoryItem[]
    ): Promise<string> {
      const suppliers = new Map<string, Supplier>();

      for (const code of new Set(
        items.map(item => item.supplier_code)
      )) {
        console.log(`  MCP: get_supplier(${code})`);

        const result = await client.callTool({
          name: "get_supplier",
          arguments: { code }
        });

        const data = result.structuredContent as {
          supplier?: Supplier;
        } | undefined;

        if (
          result.isError ||
          !data?.supplier ||
          typeof data.supplier.name !== "string" ||
          !Number.isInteger(data.supplier.lead_time_days)
        ) {
          throw new Error(
            `Could not retrieve supplier ${code}`
          );
        }

        suppliers.set(code, data.supplier);
      }

      if (items.length === 0) {
        return "No products are at or below their reorder points.";
      }

      return items.map((item, index) => {
        const supplier = suppliers.get(item.supplier_code)!;
        const shortfall = Math.max(
          0,
          item.reorder_point - Number(item.available)
        );

        return `${index + 1}. ${item.name} (${item.sku})
   Available: ${item.available}
   Reorder point: ${item.reorder_point}
   Shortfall: ${shortfall}
   Supplier: ${supplier.name}
   Supplier lead time: ${supplier.lead_time_days} days`;
      }).join("\n\n");
    }

    console.log("\nERPBridge AI Chat is ready!");
    console.log("Commands: exit | clear");
    console.log("Ask questions about inventory and suppliers.");

    while (true) {
      const question = (await rl.question("\nYou: ")).trim();

      if (!question) continue;

      if (/^(exit|quit)$/i.test(question)) break;

      if (/^clear$/i.test(question)) {
        messages.length = 0;
        messages.push({ ...systemMessage });
        lastLowStock = [];
        console.log("Conversation cleared.");
        continue;
      }

      const asksSupplier =
        /\bsuppliers?\b|\bvendors?\b|\bwho supplies\b|\bsupplied\b|\blead time\b/i
          .test(question);

      const refersToPrevious =
        /\b(these|those|them|their|previous|above|same)\b/i
          .test(question);

      // Handle supplier follow-ups using verified records.
      if (
        asksSupplier &&
        refersToPrevious &&
        lastLowStock.length > 0
      ) {
        try {
          const report = await supplierReport(lastLowStock);
          console.log("\nERPBridge AI:\n" + report);

          messages.push({ role: "user", content: question });
          messages.push({ role: "assistant", content: report });
        } catch (error) {
          console.error(
            "Supplier lookup failed:",
            error instanceof Error ? error.message : error
          );
        }

        continue;
      }

      messages.push({
        role: "user",
        content: question
      });

      try {
        let usedTool = false;
        let report: string | null = null;
        let answered = false;

        for (let round = 0; round < 5; round++) {
          const response = await ollama.chat({
            model: MODEL,
            messages,
            tools: aiTools,
            think: false,
            stream: false
          });

          messages.push(response.message);

          const calls = response.message.tool_calls ?? [];

          if (calls.length === 0) {
            if (!usedTool) {
              console.log(
                "\nNote: No MCP tool was called for this answer."
              );
            }

            console.log(
              "\nERPBridge AI:\n" +
              (response.message.content || "No answer returned.")
            );
            answered = true;
            break;
          }

          for (const call of calls) {
            const name = call.function.name;

            if (!allowed.has(name)) {
              throw new Error(`Tool not permitted: ${name}`);
            }

            const args = call.function.arguments;

            if (
              !args ||
              typeof args !== "object" ||
              Array.isArray(args)
            ) {
              throw new Error("Invalid tool arguments");
            }

            console.log(`  MCP: ${name}`);

            const result = await client.callTool({
              name,
              arguments: args
            });

            if (result.isError) {
              throw new Error(`MCP tool ${name} failed`);
            }

            usedTool = true;

            const data =
              result.structuredContent ?? result.content;

            messages.push({
              role: "tool",
              tool_name: name,
              content: JSON.stringify(data)
            });

            if (name === "find_low_stock") {
              const inventory = result.structuredContent as {
                items?: InventoryItem[];
              } | undefined;

              if (
                !Array.isArray(inventory?.items) ||
                !inventory.items.every(item =>
                  item !== null &&
                  typeof item === "object" &&
                  typeof item.sku === "string" &&
                  typeof item.name === "string" &&
                  typeof item.available === "string" &&
                  typeof item.reorder_point === "number" &&
                  typeof item.supplier_code === "string"
                )
              ) {
                throw new Error("Invalid inventory response");
              }

              lastLowStock = inventory.items;

              if (asksSupplier) {
                report = await supplierReport(lastLowStock);
              }
            }
          }

          if (report !== null) {
            console.log("\nERPBridge AI:\n" + report);
            messages.push({
              role: "assistant",
              content: report
            });
            answered = true;
            break;
          }
        }

        if (!answered) {
          console.log(
            "Could not complete the request within 5 tool rounds."
          );
        }
      } catch (error) {
        console.error(
          "Request failed:",
          error instanceof Error ? error.message : error
        );
      }
    }
  } finally {
    rl.close();
    await client.close();
    console.log("\nERPBridge AI stopped.");
  }
}

main().catch(error => {
  console.error(
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
});
